/**
 * @fileOverview Destination-level and candidate-revision caching repository (Section 11).
 *
 * Uses Supabase PostgreSQL tables (`wikimedia_image_searches`, `wikimedia_image_candidates`,
 * `wikimedia_image_rankings`, `selected_destination_images`) with an in-memory fast cache
 * layer and graceful degradation when Supabase is not configured or migrated.
 */

import { DEFAULT_ENGINE_CONFIG, type WikimediaEngineConfig } from './config';
import { normalizeText } from './text-utils';
import type {
  EnrichedCommonsCandidate,
  EngineSelectionResponse,
  EngineStopInput,
  RankedImageCandidate,
} from './types';

export interface ImageCacheStore {
  getCachedSelection(
    stop: EngineStopInput,
    config: WikimediaEngineConfig
  ): Promise<EngineSelectionResponse | null>;

  saveSelectionResult(
    stop: EngineStopInput,
    response: EngineSelectionResponse,
    ranked: RankedImageCandidate[],
    config: WikimediaEngineConfig
  ): Promise<void>;

  getCachedCandidateByPageId(
    pageId: number,
    revisionTimestamp: string | null,
    config: WikimediaEngineConfig
  ): Promise<Partial<EnrichedCommonsCandidate> | null>;

  upsertCandidates(
    candidates: EnrichedCommonsCandidate[],
    config: WikimediaEngineConfig
  ): Promise<void>;
}

/**
 * Builds canonical entity & location keys for destination-level cache deduplication.
 */
export function buildCanonicalCacheKeys(stop: EngineStopInput): {
  canonicalEntity: string;
  location: string;
  destinationKey: string;
} {
  const canonicalEntity = normalizeText(stop.attraction_name || stop.destination_name || stop.stop_id);
  const locationParts = [stop.locality, stop.city, stop.region, stop.country]
    .map((p) => normalizeText(p))
    .filter(Boolean);
  const location = locationParts.join('|');
  const destinationKey = `${canonicalEntity}::${location}`;
  return { canonicalEntity, location, destinationKey };
}

interface MemorySelectionEntry {
  expiresAt: number;
  response: EngineSelectionResponse;
}

interface MemoryCandidateEntry {
  expiresAt: number;
  revisionTimestamp: string | null;
  candidate: Partial<EnrichedCommonsCandidate>;
}

const MAX_MEMORY_SELECTIONS = 500;
const MAX_MEMORY_CANDIDATES = 2000;

export class HybridWikimediaCacheRepository implements ImageCacheStore {
  private readonly memSelections = new Map<string, MemorySelectionEntry>();
  private readonly memCandidates = new Map<number, MemoryCandidateEntry>();

  private setBoundedSelection(key: string, entry: MemorySelectionEntry): void {
    if (this.memSelections.has(key)) {
      this.memSelections.delete(key);
    } else if (this.memSelections.size >= MAX_MEMORY_SELECTIONS) {
      const oldestKey = this.memSelections.keys().next().value;
      if (oldestKey !== undefined) this.memSelections.delete(oldestKey);
    }
    this.memSelections.set(key, entry);
  }

  private setBoundedCandidate(pageId: number, entry: MemoryCandidateEntry): void {
    if (this.memCandidates.has(pageId)) {
      this.memCandidates.delete(pageId);
    } else if (this.memCandidates.size >= MAX_MEMORY_CANDIDATES) {
      const oldestKey = this.memCandidates.keys().next().value;
      if (oldestKey !== undefined) this.memCandidates.delete(oldestKey);
    }
    this.memCandidates.set(pageId, entry);
  }

  public clearMemoryCache(): void {
    this.memSelections.clear();
    this.memCandidates.clear();
  }

  private selectionMemoryKey(
    destinationKey: string,
    config: WikimediaEngineConfig
  ): string {
    return `${destinationKey}::q=${config.queryVersion}::r=${config.rankingAlgorithmVersion}::orient=${config.targetOrientation}`;
  }

  private async getSupabaseAdmin() {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      return null;
    }
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin');
      return createAdminClient() as any;
    } catch {
      return null;
    }
  }

  public async getCachedSelection(
    stop: EngineStopInput,
    config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
  ): Promise<EngineSelectionResponse | null> {
    if (stop.force_refresh) return null;

    const { canonicalEntity, location, destinationKey } = buildCanonicalCacheKeys(stop);
    const memKey = this.selectionMemoryKey(destinationKey, config);

    // 1. Check fast in-memory cache
    const mem = this.memSelections.get(memKey);
    if (mem && mem.expiresAt > Date.now()) {
      return {
        ...mem.response,
        stop_id: stop.stop_id,
        cache_hit: true,
      };
    }

    if (!config.enableDbCache) return null;

    // 2. Check Supabase destination-level cache
    const admin = await this.getSupabaseAdmin();
    if (!admin) return null;

    try {
      const { data, error } = await admin
        .from('selected_destination_images')
        .select('response_payload, expires_at, selection_status')
        .eq('canonical_entity', canonicalEntity)
        .eq('location', location)
        .eq('ranking_version', config.rankingAlgorithmVersion)
        .gt('expires_at', new Date().toISOString())
        .order('last_verified_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data?.response_payload) return null;

      const payload = data.response_payload as EngineSelectionResponse;
      if (!payload || !payload.status) return null;

      // Hydrate memory cache
      this.setBoundedSelection(memKey, {
        expiresAt: Math.min(
          Date.now() + config.apiResponseCacheTtlMs,
          Date.parse(data.expires_at) || Date.now() + config.apiResponseCacheTtlMs
        ),
        response: payload,
      });

      return {
        ...payload,
        stop_id: stop.stop_id,
        cache_hit: true,
      };
    } catch {
      return null;
    }
  }

  public async getCachedCandidateByPageId(
    pageId: number,
    revisionTimestamp: string | null,
    config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
  ): Promise<Partial<EnrichedCommonsCandidate> | null> {
    const mem = this.memCandidates.get(pageId);
    if (mem && mem.expiresAt > Date.now()) {
      // Invalidate automatically if underlying Commons revision timestamp changed
      if (!revisionTimestamp || mem.revisionTimestamp === revisionTimestamp) {
        return mem.candidate;
      }
      this.memCandidates.delete(pageId);
    }

    if (!config.enableDbCache) return null;
    const admin = await this.getSupabaseAdmin();
    if (!admin) return null;

    try {
      const staleCutoff = new Date(
        Date.now() - config.candidateMetadataTtlSeconds * 1000
      ).toISOString();

      const { data, error } = await admin
        .from('wikimedia_image_candidates')
        .select('*')
        .eq('commons_page_id', pageId)
        .gt('last_checked_at', staleCutoff)
        .maybeSingle();

      if (error || !data) return null;
      if (revisionTimestamp && data.revision_timestamp && data.revision_timestamp !== revisionTimestamp) {
        return null;
      }

      const cachedPartial: Partial<EnrichedCommonsCandidate> = {
        description: data.description ?? null,
        object_name: data.object_name ?? null,
        categories: Array.isArray(data.categories) ? data.categories : [],
        creator: data.creator ?? null,
        licence: data.licence_family
          ? {
              family: data.licence_family,
              raw_name: data.licence_name ?? null,
              url: data.licence_url ?? null,
              approved: ['CC0', 'PUBLIC_DOMAIN', 'CC_BY', 'CC_BY_SA'].includes(data.licence_family),
              commercial_allowed: ['CC0', 'PUBLIC_DOMAIN', 'CC_BY', 'CC_BY_SA'].includes(data.licence_family),
              requires_attribution: ['CC_BY', 'CC_BY_SA'].includes(data.licence_family),
              requires_share_alike: data.licence_family === 'CC_BY_SA',
              reason: `Cached licence (${data.licence_name || data.licence_family})`,
            }
          : undefined,
        attribution: data.attribution_text
          ? {
              creator: data.creator || 'Wikimedia Commons contributor',
              licence_name: data.licence_name || data.licence_family || '',
              licence_url: data.licence_url || '',
              source_page_url: data.commons_page_url || '',
              credit_text: data.attribution_text,
            }
          : undefined,
        quality_metrics: data.quality_metrics ?? null,
        url_verified: data.url_verified ?? null,
        latitude: typeof data.latitude === 'number' ? data.latitude : null,
        longitude: typeof data.longitude === 'number' ? data.longitude : null,
      };

      this.setBoundedCandidate(pageId, {
        expiresAt: Date.now() + config.apiResponseCacheTtlMs,
        revisionTimestamp: data.revision_timestamp ?? null,
        candidate: cachedPartial,
      });

      return cachedPartial;
    } catch {
      return null;
    }
  }

  public async upsertCandidates(
    candidates: EnrichedCommonsCandidate[],
    config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
  ): Promise<void> {
    if (!candidates.length) return;
    const nowIso = new Date().toISOString();

    for (const c of candidates) {
      this.setBoundedCandidate(c.commons_page_id, {
        expiresAt: Date.now() + config.apiResponseCacheTtlMs,
        revisionTimestamp: c.revision_timestamp,
        candidate: {
          description: c.description,
          object_name: c.object_name,
          categories: c.categories,
          creator: c.creator,
          licence: c.licence,
          attribution: c.attribution,
          quality_metrics: c.quality_metrics,
          url_verified: c.url_verified,
          latitude: c.latitude,
          longitude: c.longitude,
        },
      });
    }

    if (!config.enableDbCache) return;
    const admin = await this.getSupabaseAdmin();
    if (!admin) return;

    try {
      const rows = candidates.map((c) => ({
        commons_page_id: c.commons_page_id,
        commons_file_title: c.commons_file_title,
        source_url: c.original_url,
        thumbnail_url: c.thumbnail_url,
        commons_page_url: c.commons_page_url,
        width: c.width,
        height: c.height,
        mime_type: c.mime_type,
        file_size: c.file_size,
        sha1: c.sha1,
        perceptual_hash: c.quality_metrics?.perceptual_hash || null,
        revision_timestamp: c.revision_timestamp,
        description: c.description,
        object_name: c.object_name,
        categories: c.categories,
        latitude: c.latitude,
        longitude: c.longitude,
        distance_metres: c.distance_metres,
        licence_name: c.licence.raw_name,
        licence_url: c.licence.url,
        licence_family: c.licence.family,
        creator: c.attribution.creator,
        attribution_text: c.attribution.credit_text,
        quality_metrics: c.quality_metrics,
        duplicate_group_id: c.duplicate_group_id,
        url_verified: c.url_verified ?? true,
        last_checked_at: nowIso,
      }));

      await admin
        .from('wikimedia_image_candidates')
        .upsert(rows, { onConflict: 'commons_page_id' });
    } catch {
      // Non-blocking persistence
    }
  }

  public async saveSelectionResult(
    stop: EngineStopInput,
    response: EngineSelectionResponse,
    ranked: RankedImageCandidate[],
    config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
  ): Promise<void> {
    const { canonicalEntity, location, destinationKey } = buildCanonicalCacheKeys(stop);
    const memKey = this.selectionMemoryKey(destinationKey, config);

    this.setBoundedSelection(memKey, {
      expiresAt: Date.now() + config.selectedImageTtlSeconds * 1000,
      response,
    });

    if (!config.enableDbCache) return;
    const admin = await this.getSupabaseAdmin();
    if (!admin) return;

    try {
      const now = Date.now();
      const searchExpiresAt = new Date(now + config.searchCacheTtlSeconds * 1000).toISOString();
      const selectExpiresAt = new Date(now + config.selectedImageTtlSeconds * 1000).toISOString();

      // 1. Insert ImageSearch row
      const { data: searchRow } = await admin
        .from('wikimedia_image_searches')
        .insert({
          stop_id: stop.stop_id,
          canonical_entity: canonicalEntity,
          location,
          query_version: config.queryVersion,
          ranking_algorithm_version: config.rankingAlgorithmVersion,
          search_status: response.status,
          result_payload: response,
          expires_at: searchExpiresAt,
        })
        .select('search_id')
        .maybeSingle();

      const searchId: string | null = searchRow?.search_id || null;

      // 2. Fetch candidate UUID map to record rankings & selected image FK
      const pageIds = ranked.map((r) => r.candidate.commons_page_id);
      const candidateIdByPageId = new Map<number, string>();
      if (pageIds.length > 0) {
        const { data: candRows } = await admin
          .from('wikimedia_image_candidates')
          .select('candidate_id, commons_page_id')
          .in('commons_page_id', pageIds);

        if (Array.isArray(candRows)) {
          for (const row of candRows) {
            candidateIdByPageId.set(Number(row.commons_page_id), row.candidate_id);
          }
        }
      }

      // 3. Persist ImageRanking rows
      if (searchId && ranked.length > 0) {
        const rankingRows = ranked
          .map((r) => {
            const candidateId = candidateIdByPageId.get(r.candidate.commons_page_id);
            if (!candidateId) return null;
            return {
              search_id: searchId,
              candidate_id: candidateId,
              ranking_algorithm_version: config.rankingAlgorithmVersion,
              entity_score: r.scores.entity_relevance,
              geographic_score: r.scores.geographic_relevance,
              context_score: r.scores.contextual_relevance,
              category_score: r.scores.category_relevance,
              technical_quality_score: r.scores.technical_quality,
              metadata_score: r.scores.metadata_completeness,
              aspect_ratio_score: r.scores.display_suitability,
              total_score: r.total_score,
              confidence_level: r.confidence,
              ranking_reasons: r.reasons,
              warnings: r.warnings,
            };
          })
          .filter(Boolean);

        if (rankingRows.length > 0) {
          await admin
            .from('wikimedia_image_rankings')
            .upsert(rankingRows, {
              onConflict: 'search_id,candidate_id,ranking_algorithm_version',
            });
        }
      }

      // 4. Upsert SelectedDestinationImage
      const topPageId = ranked[0]?.candidate.commons_page_id;
      const selectedCandidateId =
        response.status === 'selected' && topPageId
          ? candidateIdByPageId.get(topPageId) || null
          : null;

      await admin
        .from('selected_destination_images')
        .upsert(
          {
            destination_or_stop_id: destinationKey,
            canonical_entity: canonicalEntity,
            location,
            candidate_id: selectedCandidateId,
            search_id: searchId,
            selection_status: response.status,
            ranking_version: config.rankingAlgorithmVersion,
            response_payload: response,
            last_verified_at: response.last_verified_at,
            expires_at: selectExpiresAt,
          },
          { onConflict: 'destination_or_stop_id' }
        );
    } catch {
      // Non-blocking DB cache write
    }
  }
}

export const defaultCacheRepository = new HybridWikimediaCacheRepository();
