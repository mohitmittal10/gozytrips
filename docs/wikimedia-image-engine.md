# Wanderlabs — Wikimedia Image Retrieval, Filtering, Ranking & Selection Engine

## 1. Architecture Overview

The engine provides a deterministic, explainable, low-cost pipeline for retrieving, verifying, deduplicating, ranking, and caching real-world photographs from **Wikimedia Commons** and **Wikimedia GeoData** for Wanderlabs itinerary stops.

> **Core Constraint:** No AI image generation, AI image ranking, vision-language models, CLIP embeddings, or paid image search APIs are used anywhere inside the retrieval or ranking engine. Gemini (`gemini-3.5-flash-lite`) is used strictly upstream in `wikimedia-query-planner.ts` to produce search query strings when callers do not supply `search_queries` directly.

### Module Breakdown (`src/lib/wikimedia-engine/`)

| Module | Responsibility |
| --- | --- |
| `types.ts` | Input/output contracts (`EngineStopInput`, `EngineSelectionResponse`), metadata, score breakdown, rejection & telemetry types |
| `config.ts` | Tunable weights, category search radii, licence allowlist, confidence thresholds, negative/positive dictionaries, and cache TTLs |
| `text-utils.ts` | Unicode NFKD diacritic stripping, tokenization, boundary phrase matching, ordered phrase overlap, Dice similarity, and Haversine distance |
| `commons-client.ts` | Concurrency-capped (`<= 3`) Wikimedia Commons & GeoData client with HTTP 429/503 `Retry-After` handling, exponential backoff, `maxlag`, and short-lived response caching |
| `metadata-extractor.ts` | Parses `imageinfo`, `extmetadata`, `categories`, and `coordinates`; strictly classifies licences (`CC0`, `PUBLIC_DOMAIN`, `CC_BY`, `CC_BY_SA` vs `NC`/`ND`/`UNKNOWN`) and formats compliant attribution |
| `image-processor.ts` | CPU-only image analysis using `sharp` on resized thumbnails (`320px` / `256x256` / `9x8`): 64-bit dHash perceptual hash, 3x3 Laplacian variance sharpness, luminance exposure distribution, 8x8 JPEG blockiness artifact score, and animated frame detection |
| `hard-filter.ts` | Staged exclusion of SVG/PDF/video/audio/icons/logos/maps, animated images, sub-threshold resolutions, missing/unapproved licences, unavailable URLs, and exact + perceptual duplicates |
| `scoring-engine.ts` | Deterministic 100-point weighted scorer (Entity 35, Geo 25, Context 15, Category 10, Technical Quality 10, Metadata 3, Display Suitability 2) with explainable reasons & warnings |
| `selection-engine.ts` | Confidence classification (`high >= 82`, `medium >= 68`, `low < 68`), runner-up ambiguity detection (`< 5` pts), and `no_verified_image` protection (never substitutes unrelated photos) |
| `cache-repository.ts` | Hybrid in-memory + Supabase destination-level and candidate-revision cache persistence |
| `retrieval-pipeline.ts` | 6-stage expansion orchestrator with request/time budgets and staged `extmetadata` / thumbnail shortlisting |
| `index.ts` | Public API (`resolveStopImage`, `resolveItineraryStopImages`) |

### Data Flow

```text
EngineStopInput (attraction, category, location, coords, search_queries)
  │
  ▼
[0] Destination Cache Check (Memory + selected_destination_images)
  │ (miss)
  ▼
[1..6] Controlled Retrieval Stages (budgeted <= 28 API calls, concurrency <= 3)
  ├── Stage 1: MediaWiki list=search (ns=6) for supplied search_queries
  ├── Stage 2: Wikimedia GeoData list=geosearch (ns=6) at category radius
  ├── Stage 3: Aliases & local names (if unique pool < threshold)
  ├── Stage 4: Commons Category traversal (depth <= 1)
  ├── Stage 5: Expanded geo radius (up to 2x category radius, max 10km)
  └── Stage 6: Broad entity+country fallback (preserving target identity)
  │
  ▼
Lightweight Hydration (batch imageinfo: url|size|mime|timestamp|sha1)
  │
  ▼
Pre-Filter (MIME, title patterns, min resolution) ──► Shortlist top 25
  │
  ▼
Staged Extmetadata + Categories (ONLY for top 25 shortlist)
  │
  ▼
Hard Filter (strict commercial licence allowlist + resolution + MIME)
  │
  ▼
Thumbnail CPU Quality & dHash Analysis (ONLY for top 12 eligible, 320px thumb)
  │
  ▼
Perceptual + SHA-1 Deduplication (keeps highest quality representative)
  │
  ▼
Deterministic 100-pt Scoring ──► Confidence & Ambiguity Selection ──► DB Cache
```

---

## 2. Database Schema & Migrations

Migration file: `supabase/migrations/20260615000000_add_wikimedia_image_engine.sql`

- **`wikimedia_image_searches`**: Stores stop/destination search audits, algorithm versions, and search status.
- **`wikimedia_image_candidates`**: Caches Commons file metadata, `sha1`, `perceptual_hash`, `revision_timestamp`, licence classification, attribution text, and CPU `quality_metrics` keyed by unique `commons_page_id`.
- **`wikimedia_image_rankings`**: Stores explainable per-criterion scores (`entity_score`, `geographic_score`, `context_score`, `category_score`, `technical_quality_score`, `metadata_score`, `aspect_ratio_score`, `total_score`), `confidence_level`, `ranking_reasons`, and `warnings`.
- **`selected_destination_images`**: Canonical destination-level cache (`canonical_entity` + `location` + `ranking_version`) so repeated trips to the same attraction reuse verified selections without hitting Wikimedia.
- **`wikimedia_image_jobs`**: Background worker queue for asynchronous batch resolution (`pending`, `processing`, `completed`, `failed`, retry backoff).

---

## 3. Configuration Reference

All defaults live in `DEFAULT_ENGINE_CONFIG` (`src/lib/wikimedia-engine/config.ts`) and can be overridden per call via `createEngineConfig(overrides)`:

| Parameter | Default | Purpose |
| --- | --- | --- |
| `maxConcurrency` | `3` | Max concurrent HTTP calls to Wikimedia Commons |
| `totalRequestBudget` | `28` | Hard cap on Wikimedia API calls per stop |
| `textResultsPerQuery` | `30` | Max hits retrieved per text search query |
| `geoResultsLimit` | `30` | Max hits retrieved per GeoData query |
| `shortlistForExtMetadata` | `25` | Max pre-filtered candidates enriched with `extmetadata` |
| `shortlistForPixelAnalysis` | `12` | Max eligible candidates downloaded (320px thumb) for CPU pixel metrics |
| `categoryRadiiMetres` | monument `500`, building `300`, viewpoint `1500`, waterfall `1500`, village `3000`, beach `3000`, lake `4000`, mountain/natural/general `5000` | Initial GeoData search radius by stop category |
| `minWidth` / `minHeight` | `600` / `400` | Minimum accepted pixel dimensions |
| `preferredLongerDimension` | `1200` | Full resolution score threshold |
| `allowedLicences` | `['CC0', 'PUBLIC_DOMAIN', 'CC_BY', 'CC_BY_SA']` | Commercial production licence allowlist (`NC`/`ND`/`UNKNOWN` rejected) |
| `dHashDuplicateThreshold` | `6` | Max Hamming distance (of 64 bits) for perceptual duplicate clustering |
| `weights` | Entity `35`, Geo `25`, Context `15`, Category `10`, Quality `10`, Metadata `3`, Display `2` | 100-point deterministic scoring distribution |
| `highConfidenceMinScore` | `82` | Minimum score for `high` confidence (requires strong entity + corroboration) |
| `mediumConfidenceMinScore` | `68` | Minimum score for `medium` confidence (`< 68` always `no_verified_image`) |
| `ambiguityMarginPoints` | `5` | Margin below which distinct top-2 candidates flag `ambiguous` |
| `targetAspectRatio` / `targetOrientation` | `16 / 9` / `'landscape'` | Display container suitability target |
| `searchCacheTtlSeconds` | `7 days` | Search result TTL |
| `candidateMetadataTtlSeconds` | `30 days` | Commons file metadata & quality cache TTL |
| `selectedImageTtlSeconds` | `14 days` | Destination-level selected image cache TTL |

### Environment Variables

- `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`: Used by `createAdminClient()` for DB cache reads/writes and worker job processing.
- `CRON_SECRET`: Required bearer/`x-cron-secret` secret to invoke `GET`/`POST /api/wikimedia/worker` or service-level `/api/wikimedia/resolve`.
- `GEMINI_API_KEY`: Used only if `/api/wikimedia/resolve` or itinerary generation needs to generate `search_queries` upstream when the caller did not provide them.

---

## 4. API Endpoints & Background Worker

- **`POST /api/wikimedia/resolve`**:
  - Accepts either a single `EngineStopInput` or `{ stops: EngineStopInput[], mode: "sync" | "enqueue" }`.
  - When `mode: "sync"`, resolves deterministically and returns the `EngineSelectionResponse` JSON (`stop_id`, `status`, `selected_image`, `alternatives`, `attribution`, `score_breakdown`, `ranking_version`, `last_verified_at`).
  - When `mode: "enqueue"`, writes pending jobs into `wikimedia_image_jobs` and returns `{ status: "processing", jobs }`.
- **`GET /api/wikimedia/resolve?stop_id=<id>`**:
  - Returns cached selection or live job status (`processing`, `selected`, `ambiguous`, `needs_review`, `no_verified_image`).
- **`GET` / `POST /api/wikimedia/worker?limit=5`**:
  - Authenticated via `CRON_SECRET` (`Authorization: Bearer <CRON_SECRET>` or `x-cron-secret`).
  - Claims pending jobs, enforces `maxlag=5` and `maxConcurrency=2`, persists results & retries failures with exponential backoff.

---

## 5. Deployment Instructions

1. **Apply Database Migration:**
   Run `supabase/migrations/20260615000000_add_wikimedia_image_engine.sql` against your Supabase Postgres instance (`supabase db push` or SQL Editor).
2. **Verify Next.js Server External Packages:**
   Ensure `'sharp'` remains in `serverExternalPackages` in `next.config.ts` so native libvips bindings load outside Turbopack bundling.
3. **Configure Secrets:**
   Set `CRON_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY` in your hosting environment.
4. **Schedule Background Worker (Optional for Async Jobs):**
   Configure a cron scheduler (e.g. Cloud Scheduler / Vercel Cron / GitHub Actions) to call `POST /api/wikimedia/worker?limit=10` with `Authorization: Bearer $CRON_SECRET`.
5. **Run Verification Suite:**
   ```bash
   npx tsc --noEmit
   npm test
   ```

---

## 6. Cost & Wikimedia API Usage Optimisation Notes

1. **Zero Paid Image APIs:** Wikimedia Commons & GeoData APIs are free; CPU image processing uses open-source `sharp` locally with zero external inference cost.
2. **Staged Retrieval Saves >75% API Payload:** Initial searches fetch only `list=search` / `list=geosearch` + lightweight `imageinfo` (`url|size|mime|timestamp|sha1`). Expensive `extmetadata` and `categories` are fetched **only** for the top 25 pre-filtered candidates.
3. **Thumbnail-Only Downloads:** Quality analysis and perceptual hashing download **320px thumbnails** (typically 15–35 KB) rather than multi-megabyte full originals, capped at the top 12 eligible candidates.
4. **Destination & Revision Caching:** Repeat itineraries for the same destination hit `selected_destination_images` (0 Wikimedia calls). Candidate metadata and CPU quality scores are cached by `commons_page_id` + `revision_timestamp`.
5. **Respectful Citizen Behaviour:** Concurrency is bounded at `<= 3`, `Retry-After` and 429/503 exponential backoff are enforced, and background workers automatically attach `maxlag=5`.
