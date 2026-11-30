/**
 * @fileOverview Hard filtering and duplicate-clustering engine (Section 6).
 *
 * Eliminates ineligible files before scoring:
 * - File type (static photographic MIME types only; excludes SVG, PDF, audio, video, icons, logos, maps)
 * - Animated image rejection (when static photo is required)
 * - Resolution minimums (configurable minWidth, minHeight)
 * - Licence allowlist & commercial safety (rejects missing/unknown/NC/ND/restricted licences)
 * - URL availability & decode verification
 * - Duplicate detection (SHA-1, normalized title/revision, perceptual dHash Hamming distance)
 */

import { DEFAULT_ENGINE_CONFIG, type WikimediaEngineConfig } from './config';
import { hammingDistanceHex64 } from './image-processor';
import { isLicenceFamilyAllowed } from './metadata-extractor';
import { normalizeCommonsTitle } from './text-utils';
import type {
  EnrichedCommonsCandidate,
  RawCommonsCandidate,
  RejectedCandidateRecord,
} from './types';

export interface HardFilterResult {
  eligible: EnrichedCommonsCandidate[];
  rejected: RejectedCandidateRecord[];
}

/**
 * Lightweight pre-filter executed BEFORE expensive extmetadata & thumbnail downloads.
 * Rejects obvious non-photographic file types, excluded titles, and below-min resolutions.
 */
export function preFilterRawCandidates(
  candidates: RawCommonsCandidate[],
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG,
  allowAnimatedOverride?: boolean
): { passed: RawCommonsCandidate[]; rejected: RejectedCandidateRecord[] } {
  const passed: RawCommonsCandidate[] = [];
  const rejected: RejectedCandidateRecord[] = [];
  const allowAnimated = allowAnimatedOverride ?? !config.excludeAnimated;

  for (const c of candidates) {
    const titleLower = c.commons_file_title.toLowerCase();
    const mimeLower = c.mime_type.toLowerCase();

    // 1. Excluded MIME types (SVG, PDF, video, audio, icon)
    if (mimeLower && config.excludedMimeTypes.includes(mimeLower)) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'file_type',
        reason_detail: `Excluded MIME type: ${mimeLower}`,
      });
      continue;
    }

    // Animated GIF explicitly rejected when static photo required (WebP animation checked during buffer metadata)
    if (!allowAnimated && mimeLower === 'image/gif') {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'animated',
        reason_detail: 'GIF files excluded when static photograph is required',
      });
      continue;
    }

    // Require allowed photographic MIME if known
    if (mimeLower && !config.allowedMimeTypes.includes(mimeLower) && mimeLower !== 'image/gif') {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'file_type',
        reason_detail: `Unsupported MIME type: ${mimeLower}`,
      });
      continue;
    }

    // 2. Title exclusion patterns (maps, diagrams, logos, icons, flags, etc.)
    const excludedPattern = config.excludedTitlePatterns.find((re) => re.test(titleLower));
    if (excludedPattern) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'title_excluded',
        reason_detail: 'File title matches non-photographic/excluded pattern (map, icon, logo, diagram, or non-photo format)',
      });
      continue;
    }

    // 3. Resolution check (when dimensions are available)
    if (c.width > 0 && c.height > 0) {
      if (c.width < config.minWidth || c.height < config.minHeight) {
        rejected.push({
          commons_page_id: c.commons_page_id,
          commons_file_title: c.commons_file_title,
          reason_code: 'resolution',
          reason_detail: `Dimensions ${c.width}x${c.height} below minimum ${config.minWidth}x${config.minHeight}`,
        });
        continue;
      }
    } else {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'resolution',
        reason_detail: 'Missing image dimensions',
      });
      continue;
    }

    passed.push(c);
  }

  return { passed, rejected };
}

/**
 * Full hard filtering after extmetadata & pixel analysis, including strict licence
 * validation, availability checks, and duplicate clustering.
 */
export function applyHardFilters(
  candidates: EnrichedCommonsCandidate[],
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG,
  allowAnimatedOverride?: boolean
): HardFilterResult {
  const prePassed: EnrichedCommonsCandidate[] = [];
  const rejected: RejectedCandidateRecord[] = [];
  const allowAnimated = allowAnimatedOverride ?? !config.excludeAnimated;

  for (const c of candidates) {
    const titleLower = c.commons_file_title.toLowerCase();
    const mimeLower = c.mime_type.toLowerCase();

    // A. File type & excluded title checks
    if (mimeLower && config.excludedMimeTypes.includes(mimeLower)) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'file_type',
        reason_detail: `Excluded MIME type: ${mimeLower}`,
      });
      continue;
    }

    if (mimeLower && !config.allowedMimeTypes.includes(mimeLower) && !(allowAnimated && mimeLower === 'image/gif')) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'file_type',
        reason_detail: `Unsupported photographic MIME type: ${mimeLower}`,
      });
      continue;
    }

    if (!allowAnimated && c.quality_metrics?.is_animated) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'animated',
        reason_detail: 'Animated multi-frame image excluded',
      });
      continue;
    }

    if (config.excludedTitlePatterns.some((re) => re.test(titleLower))) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'title_excluded',
        reason_detail: 'Non-photographic file title excluded',
      });
      continue;
    }

    // B. Resolution check
    if (c.width < config.minWidth || c.height < config.minHeight) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'resolution',
        reason_detail: `Dimensions ${c.width}x${c.height} below minimum ${config.minWidth}x${config.minHeight}`,
      });
      continue;
    }

    // C. Licence check (never allow missing, unknown, or non-commercial/unapproved licences)
    if (c.licence.family === 'UNKNOWN') {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'licence_missing',
        reason_detail: c.licence.reason,
      });
      continue;
    }

    if (
      !c.licence.approved ||
      !isLicenceFamilyAllowed(c.licence.family, config.allowedLicences) ||
      (config.allowStrictCommercialOnly && !c.licence.commercial_allowed)
    ) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'licence_unapproved',
        reason_detail: c.licence.reason,
      });
      continue;
    }

    // D. Availability & decode check
    if (!c.original_url || !/^https?:\/\//i.test(c.original_url) || c.url_verified === false) {
      rejected.push({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        reason_code: 'unavailable',
        reason_detail: 'Image URL missing or failed availability/decode check',
      });
      continue;
    }

    prePassed.push(c);
  }

  // E. Duplicate clustering & best-representative preservation
  const deduped = deduplicateEligibleCandidates(prePassed, config);
  return {
    eligible: deduped.eligible,
    rejected: [...rejected, ...deduped.duplicates],
  };
}

/**
 * Deterministic representative comparator: chooses the highest-quality version
 * within a duplicate group regardless of API retrieval order.
 */
function representativeRankValue(c: EnrichedCommonsCandidate): number {
  const pixelArea = Math.min(c.width * c.height, 8_000_000) / 1_000_000; // 0..8
  const tech = c.quality_metrics?.total_technical_score ?? 0;
  const metaBonus =
    (c.description ? 0.5 : 0) +
    (c.creator ? 0.5 : 0) +
    (c.categories.length > 0 ? 0.5 : 0) +
    (typeof c.latitude === 'number' ? 0.5 : 0);
  return tech * 10 + pixelArea + metaBonus;
}

/**
 * Groups near-identical or exact duplicates via SHA-1, normalized title, and 64-bit dHash
 * Hamming distance, keeping only the highest-quality representative per cluster.
 */
export function deduplicateEligibleCandidates(
  candidates: EnrichedCommonsCandidate[],
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): { eligible: EnrichedCommonsCandidate[]; duplicates: RejectedCandidateRecord[] } {
  if (candidates.length <= 1) {
    return {
      eligible: candidates.map((c) => ({
        ...c,
        duplicate_group_id: `grp_${c.commons_page_id}`,
      })),
      duplicates: [],
    };
  }

  // Sort deterministically so clustering is independent of API retrieval order
  const sorted = [...candidates].sort((a, b) => {
    const diff = representativeRankValue(b) - representativeRankValue(a);
    if (Math.abs(diff) > 0.0001) return diff;
    return a.commons_page_id - b.commons_page_id;
  });

  const representatives: EnrichedCommonsCandidate[] = [];
  const duplicates: RejectedCandidateRecord[] = [];
  const seenPageIds = new Set<number>();
  const seenSha1 = new Map<string, EnrichedCommonsCandidate>();
  const seenNormTitle = new Map<string, EnrichedCommonsCandidate>();

  for (const cand of sorted) {
    if (seenPageIds.has(cand.commons_page_id)) continue;
    seenPageIds.add(cand.commons_page_id);

    let dupOf: EnrichedCommonsCandidate | undefined;
    let dupReason = '';

    // 1. Exact SHA-1 match
    if (cand.sha1 && seenSha1.has(cand.sha1)) {
      dupOf = seenSha1.get(cand.sha1);
      dupReason = `Exact SHA-1 duplicate of ${dupOf!.commons_file_title}`;
    }

    // 2. Normalized Commons title match (stripped extension/copy suffixes like "_2" only when identical base)
    if (!dupOf) {
      const normTitle = normalizeCommonsTitle(cand.commons_file_title);
      if (normTitle && seenNormTitle.has(normTitle)) {
        dupOf = seenNormTitle.get(normTitle);
        dupReason = `Normalized title duplicate of ${dupOf!.commons_file_title}`;
      }
    }

    // 3. Perceptual dHash Hamming distance match (detects resized copies & near-identical crops)
    const candHash = cand.quality_metrics?.perceptual_hash;
    if (!dupOf && candHash) {
      for (const rep of representatives) {
        const repHash = rep.quality_metrics?.perceptual_hash;
        if (!repHash) continue;
        const dist = hammingDistanceHex64(candHash, repHash);
        if (dist <= config.dHashDuplicateThreshold) {
          dupOf = rep;
          dupReason = `Perceptual dHash duplicate (Hamming distance ${dist} <= ${config.dHashDuplicateThreshold}) of ${rep.commons_file_title}`;
          break;
        }
      }
    }

    if (dupOf) {
      duplicates.push({
        commons_page_id: cand.commons_page_id,
        commons_file_title: cand.commons_file_title,
        reason_code: 'duplicate',
        reason_detail: dupReason,
        duplicate_of_page_id: dupOf.commons_page_id,
      });
      continue;
    }

    const groupId = `grp_${cand.commons_page_id}`;
    const tagged = { ...cand, duplicate_group_id: groupId };
    representatives.push(tagged);

    if (cand.sha1) seenSha1.set(cand.sha1, tagged);
    const normTitle = normalizeCommonsTitle(cand.commons_file_title);
    if (normTitle) seenNormTitle.set(normTitle, tagged);
  }

  return { eligible: representatives, duplicates };
}
