/**
 * @fileOverview End-to-end deterministic Wikimedia image retrieval, staged metadata
 * extraction, hard filtering, quality analysis, ranking and selection pipeline.
 *
 * Implements controlled 6-stage expansion (Section 9), staged extmetadata shortlisting
 * (Section 5), thumbnail-only CPU analysis (Section 14), and destination caching (Section 11).
 */

import { defaultCacheRepository, type ImageCacheStore } from './cache-repository';
import {
  WikimediaCommonsClient,
  type CommonsApiPage,
  type CommonsGeoHit,
  type CommonsSearchHit,
} from './commons-client';
import {
  DEFAULT_ENGINE_CONFIG,
  normalizeStopCategory,
  type WikimediaEngineConfig,
} from './config';
import { applyHardFilters, preFilterRawCandidates } from './hard-filter';
import { analyzeImageBuffer } from './image-processor';
import { enrichCandidateFromApiPage, toRawCandidate } from './metadata-extractor';
import { rankCandidates } from './scoring-engine';
import { selectFinalImage } from './selection-engine';
import {
  computeTokenRecall,
  containsExactPhrase,
  haversineDistanceMeters,
  normalizeCommonsTitle,
  normalizeText,
  tokenize,
} from './text-utils';
import type {
  DiscoveryStage,
  EnrichedCommonsCandidate,
  EngineSelectionResponse,
  EngineStopInput,
  RawCommonsCandidate,
  RejectedCandidateRecord,
} from './types';

export interface RetrievalPipelineDeps {
  config?: WikimediaEngineConfig;
  client?: WikimediaCommonsClient;
  cache?: ImageCacheStore;
}

/**
 * Lightweight pre-score used ONLY to shortlist top candidates before fetching
 * expensive `extmetadata` and downloading thumbnails for CPU pixel analysis.
 */
function computeLightweightPreScore(
  stop: EngineStopInput,
  c: RawCommonsCandidate
): number {
  const titleNorm = normalizeCommonsTitle(c.commons_file_title);
  const titleTokens = tokenize(titleNorm);
  const attrTokens = tokenize(stop.attraction_name);
  const cityTokens = tokenize(stop.city || '');

  let score = 0;
  if (containsExactPhrase(titleNorm, stop.attraction_name)) {
    score += 45;
  } else {
    score += computeTokenRecall(attrTokens, titleTokens, true) * 32;
  }

  for (const alias of [...(stop.known_aliases || []), stop.local_name || '']) {
    if (alias && containsExactPhrase(titleNorm, alias)) {
      score += 18;
      break;
    }
  }

  if (cityTokens.length > 0) {
    score += computeTokenRecall(cityTokens, titleTokens, true) * 10;
  }

  // Multi-query provenance boost
  score += Math.min(12, c.matched_queries.length * 4);

  // Geographic proximity boost if geosearch hit
  if (typeof c.geosearch_dist_m === 'number') {
    score += Math.max(0, 15 - c.geosearch_dist_m / 200);
  }

  // Resolution tie-breaker
  const longer = Math.max(c.width, c.height);
  if (longer >= 1200) score += 6;
  else if (longer >= 800) score += 3;

  return score;
}

export class WikimediaRetrievalPipeline {
  private readonly config: WikimediaEngineConfig;
  private readonly client: WikimediaCommonsClient;
  private readonly cache: ImageCacheStore;

  constructor(deps: RetrievalPipelineDeps = {}) {
    this.config = deps.config || DEFAULT_ENGINE_CONFIG;
    this.client = deps.client || new WikimediaCommonsClient({ config: this.config });
    this.cache = deps.cache || defaultCacheRepository;
  }

  private mergeCandidate(
    poolByPageId: Map<number, RawCommonsCandidate>,
    incoming: RawCommonsCandidate
  ): void {
    const existing = poolByPageId.get(incoming.commons_page_id);
    if (!existing) {
      if (poolByPageId.size < this.config.maxUniqueCandidates * 2) {
        poolByPageId.set(incoming.commons_page_id, incoming);
      }
      return;
    }

    for (const q of incoming.matched_queries) {
      if (!existing.matched_queries.includes(q)) {
        existing.matched_queries.push(q);
      }
    }
    for (const st of incoming.discovery_stages) {
      if (!existing.discovery_stages.includes(st)) {
        existing.discovery_stages.push(st);
      }
    }
    if (existing.geosearch_dist_m == null && incoming.geosearch_dist_m != null) {
      existing.geosearch_dist_m = incoming.geosearch_dist_m;
    }
    if (existing.latitude == null && incoming.latitude != null) {
      existing.latitude = incoming.latitude;
      existing.longitude = incoming.longitude;
    }
  }

  /**
   * Resolves hits (pageids) into lightweight RawCommonsCandidates via batched imageinfo queries.
   */
  private async hydrateHits(
    hits: Array<{ pageid: number; query: string; stage: DiscoveryStage; geo?: CommonsGeoHit }>,
    poolByPageId: Map<number, RawCommonsCandidate>,
    opts: { isBackgroundJob?: boolean }
  ): Promise<void> {
    if (hits.length === 0) return;

    // Track provenance for already-known pageIds without re-fetching imageinfo
    const missingPageIds: number[] = [];
    const seenMissing = new Set<number>();

    for (const h of hits) {
      const existing = poolByPageId.get(h.pageid);
      if (existing) {
        if (h.query && !existing.matched_queries.includes(h.query)) {
          existing.matched_queries.push(h.query);
        }
        if (!existing.discovery_stages.includes(h.stage)) {
          existing.discovery_stages.push(h.stage);
        }
        if (h.geo) {
          existing.geosearch_dist_m = existing.geosearch_dist_m ?? h.geo.dist;
          existing.latitude = existing.latitude ?? h.geo.lat;
          existing.longitude = existing.longitude ?? h.geo.lon;
        }
      } else if (!seenMissing.has(h.pageid)) {
        seenMissing.add(h.pageid);
        missingPageIds.push(h.pageid);
      }
    }

    if (missingPageIds.length === 0) return;

    const pages = await this.client.fetchLightweightImageInfo(missingPageIds, opts);
    const hitLookup = new Map<number, typeof hits[number]>();
    for (const h of hits) {
      if (!hitLookup.has(h.pageid)) hitLookup.set(h.pageid, h);
    }

    for (const page of pages) {
      const h = hitLookup.get(page.pageid);
      const raw = toRawCandidate(
        page,
        h?.query,
        h?.stage,
        h?.geo?.dist ?? null,
        h?.geo?.lat ?? null,
        h?.geo?.lon ?? null
      );
      if (raw) {
        this.mergeCandidate(poolByPageId, raw);
      }
    }
  }

  /**
   * Executes the full 6-stage retrieval, staged filtering, CPU quality analysis,
   * deterministic ranking, confidence selection, and caching pipeline for one stop.
   */
  public async resolveStop(stop: EngineStopInput): Promise<EngineSelectionResponse> {
    const startedAt = Date.now();
    const startReqCount = this.client.getRequestCount();

    // 0. Check destination-level cache first
    const cached = await this.cache.getCachedSelection(stop, this.config);
    if (cached) {
      return cached;
    }

    const opts = { isBackgroundJob: Boolean(stop.is_background_job) };
    const category = normalizeStopCategory(stop.stop_category);
    const baseRadius = this.config.categoryRadiiMetres[category] || 5000;
    const poolByPageId = new Map<number, RawCommonsCandidate>();
    const stagesExecuted: DiscoveryStage[] = [];
    let rawHitsCount = 0;

    const hasCoords = typeof stop.latitude === 'number' && typeof stop.longitude === 'number';
    const isTimedOut = () => Date.now() - startedAt > this.config.processingTimeoutMs;
    const hasEnoughCandidates = () => poolByPageId.size >= this.config.minCandidatesBeforeExpansion;

    // ── Stage 1: Search all specific supplied queries ────────────────────────
    const queries = Array.from(
      new Set((stop.search_queries || []).map((q) => q.trim()).filter(Boolean))
    ).slice(0, this.config.maxQueries);

    if (queries.length > 0 && !isTimedOut()) {
      stagesExecuted.push('stage1_text_queries');
      const queryResults = await Promise.all(
        queries.map(async (q) => ({
          query: q,
          hits: await this.client.searchTextFiles(q, this.config.textResultsPerQuery, opts),
        }))
      );

      const hitsToHydrate: Array<{ pageid: number; query: string; stage: DiscoveryStage }> = [];
      for (const qr of queryResults) {
        for (const h of qr.hits) {
          if (rawHitsCount >= this.config.maxRawCandidates) break;
          rawHitsCount++;
          hitsToHydrate.push({ pageid: h.pageid, query: qr.query, stage: 'stage1_text_queries' });
        }
      }
      await this.hydrateHits(hitsToHydrate, poolByPageId, opts);
    }

    // ── Stage 2: Geographical search using supplied coordinates ──────────────
    if (
      hasCoords &&
      stagesExecuted.length < this.config.maxExpansionStages &&
      !isTimedOut()
    ) {
      stagesExecuted.push('stage2_geosearch');
      const geoHits = await this.client.searchGeoFiles(
        stop.latitude!,
        stop.longitude!,
        baseRadius,
        this.config.geoResultsLimit,
        opts
      );

      const hitsToHydrate = geoHits
        .slice(0, Math.max(0, this.config.maxRawCandidates - rawHitsCount))
        .map((g) => {
          rawHitsCount++;
          return {
            pageid: g.pageid,
            query: `geosearch:${baseRadius}m`,
            stage: 'stage2_geosearch' as DiscoveryStage,
            geo: g,
          };
        });
      await this.hydrateHits(hitsToHydrate, poolByPageId, opts);
    }

    // ── Stage 3: Search established aliases and local names ──────────────────
    const aliasTerms = Array.from(
      new Set(
        [stop.local_name, ...(stop.known_aliases || [])]
          .map((a) => (a || '').trim())
          .filter((a) => a.length > 0 && !queries.some((q) => normalizeText(q) === normalizeText(a)))
      )
    ).slice(0, 3);

    if (
      !hasEnoughCandidates() &&
      aliasTerms.length > 0 &&
      stagesExecuted.length < this.config.maxExpansionStages &&
      !isTimedOut()
    ) {
      stagesExecuted.push('stage3_aliases_local');
      const locSuffix = [stop.city, stop.country].filter(Boolean).join(' ');
      const aliasResults = await Promise.all(
        aliasTerms.map(async (alias) => {
          const q = locSuffix && !containsExactPhrase(alias, stop.city || '') ? `${alias} ${locSuffix}` : alias;
          return {
            query: q,
            hits: await this.client.searchTextFiles(q, this.config.textResultsPerQuery, opts),
          };
        })
      );

      const hitsToHydrate: Array<{ pageid: number; query: string; stage: DiscoveryStage }> = [];
      for (const ar of aliasResults) {
        for (const h of ar.hits) {
          if (rawHitsCount >= this.config.maxRawCandidates) break;
          rawHitsCount++;
          hitsToHydrate.push({ pageid: h.pageid, query: ar.query, stage: 'stage3_aliases_local' });
        }
      }
      await this.hydrateHits(hitsToHydrate, poolByPageId, opts);
    }

    // ── Stage 4: Controlled Wikimedia Category traversal (depth <= 1) ────────
    if (
      !hasEnoughCandidates() &&
      stagesExecuted.length < this.config.maxExpansionStages &&
      !isTimedOut()
    ) {
      stagesExecuted.push('stage4_category_traversal');
      const catQuery = [stop.attraction_name, stop.city].filter(Boolean).join(' ');
      const matchingCats = await this.client.findMatchingCategories(catQuery, 3, opts);

      const catHits: Array<{ pageid: number; query: string; stage: DiscoveryStage }> = [];
      for (const catTitle of matchingCats.slice(0, 2)) {
        const members = await this.client.searchCategoryFiles(
          catTitle,
          this.config.categoryMembersLimit,
          opts
        );
        for (const m of members) {
          if (rawHitsCount >= this.config.maxRawCandidates) break;
          rawHitsCount++;
          catHits.push({ pageid: m.pageid, query: catTitle, stage: 'stage4_category_traversal' });
        }
      }
      await this.hydrateHits(catHits, poolByPageId, opts);
    }

    // ── Stage 5: Controlled geographic radius expansion ──────────────────────
    const expandedRadius = Math.min(baseRadius * 2, this.config.maxExpandedGeoRadiusMetres);
    if (
      hasCoords &&
      expandedRadius > baseRadius &&
      !hasEnoughCandidates() &&
      stagesExecuted.length < this.config.maxExpansionStages &&
      !isTimedOut()
    ) {
      stagesExecuted.push('stage5_expanded_geo');
      const geoHits = await this.client.searchGeoFiles(
        stop.latitude!,
        stop.longitude!,
        expandedRadius,
        this.config.geoResultsLimit,
        opts
      );

      const hitsToHydrate = geoHits
        .slice(0, Math.max(0, this.config.maxRawCandidates - rawHitsCount))
        .map((g) => {
          rawHitsCount++;
          return {
            pageid: g.pageid,
            query: `geosearch:${expandedRadius}m`,
            stage: 'stage5_expanded_geo' as DiscoveryStage,
            geo: g,
          };
        });
      await this.hydrateHits(hitsToHydrate, poolByPageId, opts);
    }

    // ── Stage 6: Less restrictive text combinations preserving entity identity
    if (
      poolByPageId.size < 4 &&
      stagesExecuted.length < this.config.maxExpansionStages &&
      !isTimedOut()
    ) {
      stagesExecuted.push('stage6_broad_fallback');
      const broadQueries = Array.from(
        new Set(
          [
            stop.attraction_name,
            stop.attraction_name && stop.country ? `${stop.attraction_name} ${stop.country}` : '',
            stop.city && category === 'general_destination' ? `${stop.city} ${stop.country || ''}`.trim() : '',
          ]
            .map((s) => s.trim())
            .filter((s) => s.length > 0 && !queries.includes(s))
        )
      );

      if (broadQueries.length > 0) {
        const broadResults = await Promise.all(
          broadQueries.map(async (q) => ({
            query: q,
            hits: await this.client.searchTextFiles(q, this.config.textResultsPerQuery, opts),
          }))
        );
        const hitsToHydrate: Array<{ pageid: number; query: string; stage: DiscoveryStage }> = [];
        for (const br of broadResults) {
          for (const h of br.hits) {
            if (rawHitsCount >= this.config.maxRawCandidates) break;
            rawHitsCount++;
            hitsToHydrate.push({ pageid: h.pageid, query: br.query, stage: 'stage6_broad_fallback' });
          }
        }
        await this.hydrateHits(hitsToHydrate, poolByPageId, opts);
      }
    }

    // ── Deduplicate unique candidates by page ID & SHA-1 before shortlisting ─
    const uniqueRaw = Array.from(poolByPageId.values())
      .slice(0, this.config.maxUniqueCandidates);

    // Lightweight pre-filter (file type, excluded titles, minimum resolution)
    const { passed: prePassed, rejected: preRejected } = preFilterRawCandidates(
      uniqueRaw,
      this.config,
      stop.allow_animated
    );

    // Deterministic pre-score to select shortlist for expensive extmetadata fetch
    const shortlistedRaw = [...prePassed]
      .sort((a, b) => {
        const diff = computeLightweightPreScore(stop, b) - computeLightweightPreScore(stop, a);
        if (Math.abs(diff) > 0.001) return diff;
        return a.commons_page_id - b.commons_page_id;
      })
      .slice(0, this.config.shortlistForExtMetadata);

    // ── Staged Metadata Extraction (extmetadata + categories ONLY for shortlist)
    const pagesNeedingExtMeta: number[] = [];
    const cachedByPageId = new Map<number, Partial<EnrichedCommonsCandidate>>();

    for (const raw of shortlistedRaw) {
      const cachedCand = await this.cache.getCachedCandidateByPageId(
        raw.commons_page_id,
        raw.revision_timestamp,
        this.config
      );
      if (cachedCand && cachedCand.categories && cachedCand.licence !== undefined) {
        cachedByPageId.set(raw.commons_page_id, cachedCand);
      } else {
        pagesNeedingExtMeta.push(raw.commons_page_id);
      }
    }

    const extPages = await this.client.fetchShortlistExtMetadata(pagesNeedingExtMeta, opts);
    const extPageMap = new Map<number, CommonsApiPage>();
    for (const p of extPages) {
      extPageMap.set(p.pageid, p);
    }

    const enrichedCandidates: EnrichedCommonsCandidate[] = shortlistedRaw.map((raw) => {
      const apiPage = extPageMap.get(raw.commons_page_id);
      const cachedPartial = cachedByPageId.get(raw.commons_page_id);
      if (!apiPage && cachedPartial) {
        const lat = cachedPartial.latitude ?? raw.latitude;
        const lon = cachedPartial.longitude ?? raw.longitude;
        const distanceMetres =
          typeof stop.latitude === 'number' &&
          typeof stop.longitude === 'number' &&
          typeof lat === 'number' &&
          typeof lon === 'number'
            ? haversineDistanceMeters(stop.latitude, stop.longitude, lat, lon)
            : raw.geosearch_dist_m ?? null;

        return {
          ...raw,
          latitude: lat,
          longitude: lon,
          distance_metres: distanceMetres,
          extmetadata_loaded: true,
          description: cachedPartial.description ?? null,
          object_name: cachedPartial.object_name ?? null,
          original_file_name: raw.commons_file_title.replace(/^File:/i, ''),
          categories: cachedPartial.categories ?? [],
          creator: cachedPartial.creator ?? null,
          credit: null,
          licence: cachedPartial.licence!,
          attribution: cachedPartial.attribution!,
          quality_metrics: cachedPartial.quality_metrics ?? null,
          url_verified: cachedPartial.url_verified ?? null,
          duplicate_group_id: null,
        };
      }

      const enriched = enrichCandidateFromApiPage(
        raw,
        apiPage,
        stop.latitude,
        stop.longitude
      );
      if (cachedPartial) {
        enriched.quality_metrics = cachedPartial.quality_metrics ?? enriched.quality_metrics;
        enriched.url_verified = cachedPartial.url_verified ?? enriched.url_verified;
      }
      return enriched;
    });

    // ── Thumbnail-only CPU image quality analysis & URL availability check ───
    // Only run on candidates that pass licence + resolution + mime checks first
    const { eligible: licenceEligible, rejected: licenceRejected } = applyHardFilters(
      enrichedCandidates,
      this.config,
      stop.allow_animated
    );

    // Pre-rank licence-eligible candidates on metadata/text/geo/category/resolution (94/100 pts)
    // so thumbnail download + CPU pixel analysis only runs on the actual top contenders.
    const prePixelRanked = rankCandidates(stop, licenceEligible, this.config);
    const analysisTargets = prePixelRanked
      .slice(0, this.config.shortlistForPixelAnalysis)
      .map((r) => r.candidate);

    if (this.config.enablePixelAnalysis || this.config.verifyCandidateUrl) {
      await Promise.all(
        analysisTargets.map(async (cand) => {
          if (cand.quality_metrics?.analyzed && cand.url_verified !== null) return;

          const probeUrl = cand.analysis_thumbnail_url || cand.thumbnail_url || cand.original_url;
          const res = await this.client.fetchImageBuffer(probeUrl);
          cand.url_verified = res.ok;

          if (this.config.enablePixelAnalysis && res.ok) {
            cand.quality_metrics = await analyzeImageBuffer(
              res.buffer,
              cand.width,
              cand.height,
              this.config
            );
          } else if (!cand.quality_metrics) {
            cand.quality_metrics = await analyzeImageBuffer(
              null,
              cand.width,
              cand.height,
              this.config
            );
          }
        })
      );
    }

    // Re-run hard filter to exclude unavailable URLs, animated multi-frame WebP/GIFs,
    // and perceptual dHash duplicates detected during CPU analysis
    const finalFilter = applyHardFilters(
      licenceEligible,
      this.config,
      stop.allow_animated
    );

    const allRejected: RejectedCandidateRecord[] = [
      ...preRejected,
      ...licenceRejected,
      ...finalFilter.rejected,
    ];

    // ── Deterministic 100-point Ranking & Confidence Selection ───────────────
    const ranked = rankCandidates(stop, finalFilter.eligible, this.config);

    const response = selectFinalImage(
      stop,
      ranked,
      {
        api_requests: Math.max(0, this.client.getRequestCount() - startReqCount),
        raw_candidates: rawHitsCount,
        unique_candidates: uniqueRaw.length,
        shortlisted_for_metadata: shortlistedRaw.length,
        eligible_after_filter: finalFilter.eligible.length,
        rejected: allRejected,
        stages_executed: stagesExecuted,
        duration_ms: Date.now() - startedAt,
      },
      this.config
    );

    // ── Persist candidate metadata, rankings & destination cache (non-blocking) ─
    void Promise.all([
      this.cache.upsertCandidates(enrichedCandidates, this.config),
      this.cache.saveSelectionResult(stop, response, ranked, this.config),
    ]).catch((err) => {
      console.warn('[WikimediaRetrievalPipeline] Background cache write failed:', err);
    });

    return response;
  }
}
