import { describe, it, expect, vi } from 'vitest';
import sharp from 'sharp';
import {
  analyzeImageBuffer,
  applyHardFilters,
  buildAttribution,
  classifyLicence,
  createEngineConfig,
  DEFAULT_ENGINE_CONFIG,
  enrichCandidateFromApiPage,
  hammingDistanceHex64,
  HybridWikimediaCacheRepository,
  preFilterRawCandidates,
  rankCandidates,
  selectFinalImage,
  WikimediaCommonsClient,
  WikimediaRetrievalPipeline,
  type EnrichedCommonsCandidate,
  type EngineStopInput,
  type RawCommonsCandidate,
} from '@/lib/wikimedia-engine';

// ── Test Fixtures & Helpers ───────────────────────────────────────────────────

function makeCandidate(
  overrides: Partial<EnrichedCommonsCandidate> & { commons_page_id: number; commons_file_title: string }
): EnrichedCommonsCandidate {
  const licence =
    overrides.licence ??
    classifyLicence('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/');
  const pageUrl =
    overrides.commons_page_url ??
    `https://commons.wikimedia.org/wiki/${encodeURIComponent(overrides.commons_file_title.replace(/ /g, '_'))}`;

  return {
    commons_page_id: overrides.commons_page_id,
    commons_file_title: overrides.commons_file_title,
    original_url:
      overrides.original_url ??
      `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(overrides.commons_file_title.replace(/^File:/i, '').replace(/ /g, '_'))}`,
    thumbnail_url: overrides.thumbnail_url ?? null,
    commons_page_url: pageUrl,
    width: overrides.width ?? 1600,
    height: overrides.height ?? 900,
    mime_type: overrides.mime_type ?? 'image/jpeg',
    file_size: overrides.file_size ?? 450_000,
    revision_timestamp: overrides.revision_timestamp ?? '2026-01-15T10:00:00Z',
    sha1: overrides.sha1 ?? `sha1_${overrides.commons_page_id}`,
    latitude: overrides.latitude !== undefined ? overrides.latitude : 26.9239,
    longitude: overrides.longitude !== undefined ? overrides.longitude : 75.8267,
    geosearch_dist_m: overrides.geosearch_dist_m ?? null,
    matched_queries: overrides.matched_queries ?? ['Hawa Mahal Jaipur'],
    discovery_stages: overrides.discovery_stages ?? ['stage1_text_queries'],
    extmetadata_loaded: true,
    description: overrides.description !== undefined ? overrides.description : 'Exterior view of the historic monument.',
    object_name: overrides.object_name !== undefined ? overrides.object_name : null,
    original_file_name: overrides.commons_file_title.replace(/^File:/i, ''),
    categories: overrides.categories ?? ['Hawa Mahal'],
    creator: overrides.creator !== undefined ? overrides.creator : 'Jane Photographer',
    credit: overrides.credit ?? null,
    licence,
    attribution:
      overrides.attribution ??
      buildAttribution(
        overrides.creator !== undefined ? overrides.creator : 'Jane Photographer',
        licence,
        pageUrl
      ),
    distance_metres: overrides.distance_metres !== undefined ? overrides.distance_metres : 15,
    quality_metrics: overrides.quality_metrics ?? null,
    url_verified: overrides.url_verified !== undefined ? overrides.url_verified : true,
    duplicate_group_id: null,
  };
}

const HAWA_MAHAL_STOP: EngineStopInput = {
  stop_id: 'stop_hawa_mahal',
  attraction_name: 'Hawa Mahal',
  stop_description: 'Visit the five-storey historic palace facade.',
  stop_category: 'monument',
  locality: 'Badi Choupad',
  city: 'Jaipur',
  region: 'Rajasthan',
  country: 'India',
  latitude: 26.9239,
  longitude: 75.8267,
  known_aliases: ['Palace of Winds'],
  search_queries: [
    'Hawa Mahal Jaipur Rajasthan India',
    'Hawa Mahal Badi Choupad Jaipur',
    'Palace of Winds Jaipur India',
    'Hawa Mahal architectural facade Jaipur',
  ],
};

function makeEmptyTelemetry(count: number) {
  return {
    api_requests: 4,
    raw_candidates: count,
    unique_candidates: count,
    shortlisted_for_metadata: count,
    eligible_after_filter: count,
    rejected: [],
    stages_executed: ['stage1_text_queries' as const],
    duration_ms: 42,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Wikimedia Image Retrieval, Filtering, Ranking & Selection Engine', () => {
  it('1. exact landmark match ranks above generic city image', () => {
    const exactLandmark = makeCandidate({
      commons_page_id: 101,
      commons_file_title: 'File:Hawa Mahal Jaipur Rajasthan India.jpg',
      description: 'Five-storey sandstone facade of Hawa Mahal in Badi Choupad, Jaipur.',
      categories: ['Hawa Mahal', 'Palaces in Jaipur'],
    });
    const genericCity = makeCandidate({
      commons_page_id: 102,
      commons_file_title: 'File:Jaipur historical buildings.jpg',
      description: 'Street view of historical buildings in Jaipur.',
      categories: ['Buildings in Jaipur', 'Architecture'],
      distance_metres: 350,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [genericCity, exactLandmark]);
    expect(ranked[0].file_title).toBe('File:Hawa Mahal Jaipur Rajasthan India.jpg');
    expect(ranked[0].total_score).toBeGreaterThan(ranked[1].total_score);
    expect(ranked[0].scores.entity_relevance).toBeGreaterThan(ranked[1].scores.entity_relevance);
    expect(ranked[0].confidence).toBe('high');
  });

  it('2. correct attraction ranks above an unrelated attraction in the same city', () => {
    const hawaMahal = makeCandidate({
      commons_page_id: 201,
      commons_file_title: 'File:Hawa Mahal facade Jaipur.jpg',
      description: 'Facade of Hawa Mahal palace in Jaipur.',
      categories: ['Hawa Mahal'],
    });
    const cityPalace = makeCandidate({
      commons_page_id: 202,
      commons_file_title: 'File:City Palace Jaipur.jpg',
      description: 'Courtyard of City Palace in Jaipur, near Hawa Mahal.',
      categories: ['City Palace, Jaipur'],
      distance_metres: 280,
      width: 2400,
      height: 1350,
    });
    const amberFort = makeCandidate({
      commons_page_id: 203,
      commons_file_title: 'File:Amber Fort Jaipur Rajasthan.jpg',
      description: 'Amber Fort overlooking Maota Lake in Jaipur.',
      categories: ['Amber Fort'],
      distance_metres: 7000,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [cityPalace, amberFort, hawaMahal]);
    expect(ranked[0].file_title).toBe('File:Hawa Mahal facade Jaipur.jpg');
    expect(ranked[0].total_score).toBeGreaterThan(80);
    // Competing landmarks should be heavily downranked / low confidence
    const cpRanked = ranked.find((r) => r.file_title === 'File:City Palace Jaipur.jpg')!;
    expect(cpRanked.confidence).toBe('low');
    expect(cpRanked.warnings.some((w) => w.includes('competing landmark'))).toBe(true);
  });

  it('3. correct location metadata increases relevance score', () => {
    const withLocation = makeCandidate({
      commons_page_id: 301,
      commons_file_title: 'File:Hawa Mahal Badi Choupad Jaipur Rajasthan India.jpg',
      description: 'Hawa Mahal in Badi Choupad, Jaipur, Rajasthan, India.',
      categories: ['Hawa Mahal', 'Jaipur'],
    });
    const withoutLocation = makeCandidate({
      commons_page_id: 302,
      commons_file_title: 'File:Hawa Mahal.jpg',
      description: 'Exterior facade.',
      categories: ['Hawa Mahal'],
      latitude: null,
      longitude: null,
      distance_metres: null,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [withoutLocation, withLocation]);
    expect(ranked[0].file_title).toBe('File:Hawa Mahal Badi Choupad Jaipur Rajasthan India.jpg');
    expect(ranked[0].total_score).toBeGreaterThan(ranked[1].total_score);
  });

  it('4. missing coordinates do not cause incorrect rejection', () => {
    const stopNoCoords: EngineStopInput = {
      ...HAWA_MAHAL_STOP,
      latitude: null,
      longitude: null,
    };
    const candNoCoords = makeCandidate({
      commons_page_id: 401,
      commons_file_title: 'File:Hawa Mahal Jaipur.jpg',
      description: 'Hawa Mahal historic palace in Jaipur, Rajasthan, India.',
      categories: ['Hawa Mahal'],
      latitude: null,
      longitude: null,
      distance_metres: null,
    });

    const filtered = applyHardFilters([candNoCoords]);
    expect(filtered.eligible).toHaveLength(1);
    const ranked = rankCandidates(stopNoCoords, filtered.eligible);
    expect(ranked[0].total_score).toBeGreaterThanOrEqual(68);
    const selection = selectFinalImage(stopNoCoords, ranked, makeEmptyTelemetry(1));
    expect(selection.status).toBe('selected');
  });

  it('5. high-resolution irrelevant image cannot beat strongly relevant image', () => {
    const relevantMedRes = makeCandidate({
      commons_page_id: 501,
      commons_file_title: 'File:Hawa Mahal Jaipur facade.jpg',
      width: 1024,
      height: 680,
      description: 'Hawa Mahal palace facade in Jaipur.',
      categories: ['Hawa Mahal'],
    });
    const irrelevantUltraHiRes = makeCandidate({
      commons_page_id: 502,
      commons_file_title: 'File:Random Sunset Highway 8K.jpg',
      width: 7680,
      height: 4320,
      description: 'Sunset over an unnamed highway.',
      categories: ['Sunsets'],
      latitude: null,
      longitude: null,
      distance_metres: null,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [irrelevantUltraHiRes, relevantMedRes]);
    expect(ranked[0].file_title).toBe('File:Hawa Mahal Jaipur facade.jpg');
    expect(ranked[0].total_score).toBeGreaterThan(ranked[1].total_score);
    expect(ranked[1].confidence).toBe('low');
  });

  it('6. low-resolution images are rejected below min and penalized below preferred', () => {
    const tiny = makeCandidate({
      commons_page_id: 601,
      commons_file_title: 'File:Hawa Mahal tiny.jpg',
      width: 400,
      height: 300,
    });
    const modest = makeCandidate({
      commons_page_id: 602,
      commons_file_title: 'File:Hawa Mahal modest.jpg',
      width: 720,
      height: 480,
    });
    const highRes = makeCandidate({
      commons_page_id: 603,
      commons_file_title: 'File:Hawa Mahal highres.jpg',
      width: 1920,
      height: 1080,
    });

    const filtered = applyHardFilters([tiny, modest, highRes]);
    expect(filtered.rejected.some((r) => r.commons_page_id === 601 && r.reason_code === 'resolution')).toBe(true);
    expect(filtered.eligible).toHaveLength(2);

    const ranked = rankCandidates(HAWA_MAHAL_STOP, filtered.eligible);
    const modestRank = ranked.find((r) => r.candidate.commons_page_id === 602)!;
    const highRank = ranked.find((r) => r.candidate.commons_page_id === 603)!;
    expect(highRank.scores.technical_quality).toBeGreaterThan(modestRank.scores.technical_quality);
    expect(modestRank.warnings.some((w) => w.includes('Modest resolution'))).toBe(true);
  });

  it('7. unapproved licences (NC, ND, Copyrighted) are rejected', () => {
    const nc = makeCandidate({
      commons_page_id: 701,
      commons_file_title: 'File:Hawa Mahal NC.jpg',
      licence: classifyLicence('CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'),
    });
    const nd = makeCandidate({
      commons_page_id: 702,
      commons_file_title: 'File:Hawa Mahal ND.jpg',
      licence: classifyLicence('CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/'),
    });
    const copyrighted = makeCandidate({
      commons_page_id: 703,
      commons_file_title: 'File:Hawa Mahal Copyright.jpg',
      licence: classifyLicence('Copyrighted', ''),
    });
    const cc0 = makeCandidate({
      commons_page_id: 704,
      commons_file_title: 'File:Hawa Mahal CC0.jpg',
      licence: classifyLicence('CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'),
    });
    const pd = makeCandidate({
      commons_page_id: 705,
      commons_file_title: 'File:Hawa Mahal PD.jpg',
      licence: classifyLicence('Public domain', ''),
    });

    const filtered = applyHardFilters([nc, nd, copyrighted, cc0, pd]);
    expect(filtered.eligible.map((e) => e.commons_page_id).sort()).toEqual([704, 705]);
    expect(filtered.rejected.filter((r) => r.reason_code === 'licence_unapproved')).toHaveLength(3);
  });

  it('8. missing or unknown licences are rejected by default', () => {
    const missingLic = makeCandidate({
      commons_page_id: 801,
      commons_file_title: 'File:Hawa Mahal no licence.jpg',
      licence: classifyLicence(null, null),
    });
    const unknownLic = makeCandidate({
      commons_page_id: 802,
      commons_file_title: 'File:Hawa Mahal custom licence.jpg',
      licence: classifyLicence('Custom Proprietary Permit', ''),
    });

    const filtered = applyHardFilters([missingLic, unknownLic]);
    expect(filtered.eligible).toHaveLength(0);
    expect(filtered.rejected).toHaveLength(2);
    expect(filtered.rejected.some((r) => r.reason_code === 'licence_missing')).toBe(true);
  });

  it('9. near-identical images are deduplicated via SHA-1 and perceptual dHash (with sharp)', async () => {
    // Generate a textured real image buffer and a resized/recompressed copy of it
    const width = 128;
    const height = 96;
    const rawRgb = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 3;
        rawRgb[idx] = (x * 3 + y * 2) % 255;
        rawRgb[idx + 1] = ((x ^ y) * 5) % 255;
        rawRgb[idx + 2] = (y * 4) % 255;
      }
    }

    const origBuf = await sharp(rawRgb, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 92 })
      .toBuffer();
    const resizedBuf = await sharp(origBuf)
      .resize(96, 72)
      .jpeg({ quality: 75 })
      .toBuffer();

    const metricsHigh = await analyzeImageBuffer(origBuf, 1920, 1440);
    const metricsLow = await analyzeImageBuffer(resizedBuf, 900, 675);

    expect(metricsHigh.perceptual_hash).toBeTruthy();
    expect(metricsLow.perceptual_hash).toBeTruthy();
    expect(hammingDistanceHex64(metricsHigh.perceptual_hash!, metricsLow.perceptual_hash!)).toBeLessThanOrEqual(6);

    const candHi = makeCandidate({
      commons_page_id: 901,
      commons_file_title: 'File:Hawa Mahal Original.jpg',
      sha1: 'sha1_unique_a',
      width: 1920,
      height: 1440,
      quality_metrics: metricsHigh,
    });
    const candCopy = makeCandidate({
      commons_page_id: 902,
      commons_file_title: 'File:Hawa Mahal Resized Copy.jpg',
      sha1: 'sha1_unique_b',
      width: 900,
      height: 675,
      quality_metrics: metricsLow,
    });
    const candShaDup = makeCandidate({
      commons_page_id: 903,
      commons_file_title: 'File:Hawa Mahal Mirror.jpg',
      sha1: 'sha1_unique_a',
      width: 1200,
      height: 900,
      quality_metrics: metricsLow,
    });

    const filtered = applyHardFilters([candCopy, candShaDup, candHi]);
    expect(filtered.eligible).toHaveLength(1);
    expect(filtered.eligible[0].commons_page_id).toBe(901); // Preserves highest quality representative!
    expect(filtered.rejected.filter((r) => r.reason_code === 'duplicate')).toHaveLength(2);
  });

  it('10. different image orientations are handled correctly', () => {
    const landscape = makeCandidate({
      commons_page_id: 1001,
      commons_file_title: 'File:Hawa Mahal Landscape.jpg',
      width: 1600,
      height: 900,
    });
    const portrait = makeCandidate({
      commons_page_id: 1002,
      commons_file_title: 'File:Hawa Mahal Portrait.jpg',
      width: 900,
      height: 1600,
    });

    const rankedLandscape = rankCandidates(
      { ...HAWA_MAHAL_STOP, target_orientation: 'landscape', target_aspect_ratio: 16 / 9 },
      [portrait, landscape]
    );
    expect(rankedLandscape[0].candidate.commons_page_id).toBe(1001);
    expect(rankedLandscape[0].scores.display_suitability).toBeGreaterThan(
      rankedLandscape[1].scores.display_suitability
    );

    const rankedPortrait = rankCandidates(
      { ...HAWA_MAHAL_STOP, target_orientation: 'portrait', target_aspect_ratio: 9 / 16 },
      [landscape, portrait]
    );
    expect(rankedPortrait[0].candidate.commons_page_id).toBe(1002);
    expect(rankedPortrait[0].scores.display_suitability).toBeGreaterThan(
      rankedPortrait[1].scores.display_suitability
    );
  });

  it('11 & 12. missing descriptions and missing categories are handled safely', () => {
    const bare = makeCandidate({
      commons_page_id: 1101,
      commons_file_title: 'File:Hawa Mahal Jaipur Rajasthan.jpg',
      description: null,
      categories: [],
      object_name: null,
      creator: null,
    });

    const filtered = applyHardFilters([bare]);
    expect(filtered.eligible).toHaveLength(1);
    const ranked = rankCandidates(HAWA_MAHAL_STOP, filtered.eligible);
    expect(ranked[0].total_score).toBeGreaterThan(0);
    expect(ranked[0].attribution.creator).toBe('Wikimedia Commons contributor');
  });

  it('13. ambiguous top candidates within 5 points are flagged as ambiguous', () => {
    // Two medium-confidence candidates with different file names within < 5 points
    const candA = makeCandidate({
      commons_page_id: 1301,
      commons_file_title: 'File:Hawa Mahal East Gate Street Jaipur.jpg',
      description: 'Five-storey historic palace monument facade view near Hawa Mahal in Jaipur.',
      categories: ['Palaces in Jaipur'],
      distance_metres: 150,
      width: 1200,
      height: 800,
    });
    const candB = makeCandidate({
      commons_page_id: 1302,
      commons_file_title: 'File:Badi Choupad Hawa Mahal Side Lane Jaipur.jpg',
      description: 'Five-storey historic palace monument facade view near Hawa Mahal in Jaipur.',
      categories: ['Palaces in Jaipur'],
      distance_metres: 160,
      width: 1200,
      height: 800,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [candA, candB]);
    expect(ranked[0].total_score).toBeGreaterThanOrEqual(68);
    expect(Math.abs(ranked[0].total_score - ranked[1].total_score)).toBeLessThan(5);
    const selection = selectFinalImage(HAWA_MAHAL_STOP, ranked, makeEmptyTelemetry(2));
    expect(selection.status).toBe('ambiguous');
    expect(selection.selected_image).toBeNull();
  });

  it('14. low-confidence candidates are auto-selected as best-effort; empty ranked list returns no_verified_image', () => {
    const unrelated = makeCandidate({
      commons_page_id: 1401,
      commons_file_title: 'File:Random Coffee Cup.jpg',
      description: 'Coffee cup on a wooden table.',
      categories: ['Coffee'],
      latitude: null,
      longitude: null,
      distance_metres: null,
    });

    const ranked = rankCandidates(HAWA_MAHAL_STOP, [unrelated]);
    expect(ranked[0].confidence).toBe('low');
    // With relaxed threshold: even low-confidence candidates are returned as 'selected'
    // (best-effort) rather than discarded, ensuring every day gets a photo.
    const selection = selectFinalImage(HAWA_MAHAL_STOP, ranked, makeEmptyTelemetry(1));
    expect(selection.status).toBe('selected');
    expect(selection.selected_image).not.toBeNull();
    expect(selection.warnings.some((w) => w.includes('Best-effort selection'))).toBe(true);

    // Truly empty ranked list still produces no_verified_image
    const emptySelection = selectFinalImage(HAWA_MAHAL_STOP, [], makeEmptyTelemetry(0));
    expect(emptySelection.status).toBe('no_verified_image');
    expect(emptySelection.selected_image).toBeNull();
  });

  it('15 & 16. repeated requests hit cache, and rate limit 429 Retry-After + 503 + maxlag work', async () => {
    let fetchCalls = 0;
    const requestedUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      fetchCalls++;
      const urlStr = typeof input === 'string' ? input : input.toString();
      requestedUrls.push(urlStr);

      // Simulate HTTP 429 with Retry-After on very first call
      if (fetchCalls === 1) {
        return new Response('Rate limited', {
          status: 429,
          headers: { 'Retry-After': '1' },
        });
      }

      // Simulate HTTP 503 on second call
      if (fetchCalls === 2) {
        return new Response('Service Unavailable', { status: 503 });
      }

      if (urlStr.includes('list=search')) {
        return new Response(
          JSON.stringify({
            query: {
              search: [{ pageid: 555, title: 'File:Hawa Mahal Jaipur facade.jpg' }],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.includes('list=geosearch')) {
        return new Response(
          JSON.stringify({
            query: {
              geosearch: [{ pageid: 555, title: 'File:Hawa Mahal Jaipur facade.jpg', lat: 26.9239, lon: 75.8267, dist: 12 }],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.includes('action=query') && urlStr.includes('pageids=')) {
        return new Response(
          JSON.stringify({
            query: {
              pages: [
                {
                  pageid: 555,
                  title: 'File:Hawa Mahal Jaipur facade.jpg',
                  coordinates: [{ lat: 26.9239, lon: 75.8267 }],
                  categories: [{ title: 'Category:Hawa Mahal' }, { title: 'Category:Palaces in Jaipur' }],
                  imageinfo: [
                    {
                      url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Hawa_Mahal.jpg',
                      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur_facade.jpg',
                      width: 1600,
                      height: 900,
                      mime: 'image/jpeg',
                      size: 320000,
                      timestamp: '2026-01-01T00:00:00Z',
                      sha1: 'sha555',
                      extmetadata: urlStr.includes('extmetadata')
                        ? {
                            ImageDescription: { value: '<p>Hawa Mahal facade in Jaipur, Rajasthan, India</p>' },
                            Artist: { value: '<a>Test Photographer</a>' },
                            LicenseShortName: { value: 'CC BY-SA 4.0' },
                            LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' },
                          }
                        : undefined,
                    },
                  ],
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200 });
    };

    const sleeps: number[] = [];
    const config = createEngineConfig({
      enableDbCache: false,
      enablePixelAnalysis: false,
      verifyCandidateUrl: true,
    });
    const client = new WikimediaCommonsClient({
      config,
      fetchImpl: mockFetch,
      sleepImpl: async (ms) => {
        sleeps.push(ms);
      },
    });
    const cache = new HybridWikimediaCacheRepository();
    const pipeline = new WikimediaRetrievalPipeline({ config, client, cache });

    const first = await pipeline.resolveStop({
      ...HAWA_MAHAL_STOP,
      search_queries: ['Hawa Mahal Jaipur'],
      is_background_job: true,
    });

    expect(sleeps[0]).toBe(1000); // Respected Retry-After: 1
    expect(sleeps.length).toBeGreaterThanOrEqual(2); // Also retried 503
    expect(requestedUrls.some((u) => u.includes('maxlag=5'))).toBe(true);
    expect(first.status).toBe('selected');
    expect(first.cache_hit).toBe(false);
    expect(first.attribution?.creator).toBe('Test Photographer');
    expect(first.attribution?.licence).toBe('CC BY-SA 4.0');

    const callsAfterFirst = fetchCalls;
    const second = await pipeline.resolveStop({
      ...HAWA_MAHAL_STOP,
      stop_id: 'stop_another_itinerary_same_place',
      search_queries: ['Hawa Mahal Jaipur'],
    });
    expect(second.cache_hit).toBe(true);
    expect(second.selected_image?.image_url).toBe(first.selected_image?.image_url);
    expect(fetchCalls).toBe(callsAfterFirst); // Zero extra network calls!
  });

  it('17. ranking is completely deterministic regardless of candidate retrieval order', () => {
    const c1 = makeCandidate({
      commons_page_id: 1,
      commons_file_title: 'File:Hawa Mahal Jaipur India.jpg',
      categories: ['Hawa Mahal'],
    });
    const c2 = makeCandidate({
      commons_page_id: 2,
      commons_file_title: 'File:Hawa Mahal facade view.jpg',
      categories: ['Hawa Mahal'],
      distance_metres: 60,
    });
    const c3 = makeCandidate({
      commons_page_id: 3,
      commons_file_title: 'File:Jaipur Street Market.jpg',
      categories: ['Jaipur'],
      distance_metres: 200,
    });

    const r1 = rankCandidates(HAWA_MAHAL_STOP, [c1, c2, c3]);
    const r2 = rankCandidates(HAWA_MAHAL_STOP, [c3, c1, c2]);
    const r3 = rankCandidates(HAWA_MAHAL_STOP, [c2, c3, c1]);

    expect(r1.map((x) => [x.candidate.commons_page_id, x.total_score])).toEqual(
      r2.map((x) => [x.candidate.commons_page_id, x.total_score])
    );
    expect(r1.map((x) => [x.candidate.commons_page_id, x.total_score])).toEqual(
      r3.map((x) => [x.candidate.commons_page_id, x.total_score])
    );
  });

  it('18. multi-category stop fixtures (village, beach, mountain, lake, waterfall, viewpoint, building)', () => {
    const categoryFixtures: Array<{ stop: EngineStopInput; match: EnrichedCommonsCandidate; wrong: EnrichedCommonsCandidate }> = [
      {
        stop: {
          stop_id: 'fix_village',
          attraction_name: 'Khajjiar',
          stop_category: 'village',
          city: 'Chamba',
          region: 'Himachal Pradesh',
          country: 'India',
          latitude: 32.5481,
          longitude: 76.0604,
          search_queries: ['Khajjiar village Himachal Pradesh India'],
        },
        match: makeCandidate({
          commons_page_id: 2001,
          commons_file_title: 'File:Khajjiar village meadow Himachal Pradesh.jpg',
          description: 'Rural village panorama of Khajjiar in Chamba, Himachal Pradesh.',
          categories: ['Khajjiar', 'Villages in Himachal Pradesh'],
          latitude: 32.548,
          longitude: 76.06,
          distance_metres: 50,
        }),
        wrong: makeCandidate({
          commons_page_id: 2002,
          commons_file_title: 'File:Shimla Mall Road building.jpg',
          description: 'Shopping street in Shimla.',
          categories: ['Shimla'],
          latitude: 31.1048,
          longitude: 77.1734,
          distance_metres: 190_000,
        }),
      },
      {
        stop: {
          stop_id: 'fix_beach',
          attraction_name: 'Radhanagar Beach',
          stop_category: 'beach',
          city: 'Havelock Island',
          country: 'India',
          latitude: 11.9845,
          longitude: 92.951,
          search_queries: ['Radhanagar Beach Havelock Island'],
        },
        match: makeCandidate({
          commons_page_id: 2003,
          commons_file_title: 'File:Radhanagar Beach Havelock Island shoreline.jpg',
          description: 'Sandy coast and ocean waves at Radhanagar Beach, Havelock Island.',
          categories: ['Radhanagar Beach', 'Beaches of Andaman and Nicobar Islands'],
          latitude: 11.9845,
          longitude: 92.951,
          distance_metres: 30,
        }),
        wrong: makeCandidate({
          commons_page_id: 2004,
          commons_file_title: 'File:Hotel Lobby Indoor Pool.jpg',
          description: 'Indoor swimming pool at resort.',
          categories: ['Swimming pools'],
          latitude: null,
          longitude: null,
          distance_metres: null,
        }),
      },
      {
        stop: {
          stop_id: 'fix_mountain',
          attraction_name: 'Matterhorn',
          stop_category: 'mountain',
          city: 'Zermatt',
          country: 'Switzerland',
          latitude: 45.9766,
          longitude: 7.6585,
          search_queries: ['Matterhorn Zermatt Switzerland'],
        },
        match: makeCandidate({
          commons_page_id: 2005,
          commons_file_title: 'File:Matterhorn summit ridge Zermatt Switzerland.jpg',
          description: 'Snow-capped mountain peak of Matterhorn above Zermatt in the Alps.',
          categories: ['Matterhorn', 'Mountains of Switzerland'],
          latitude: 45.9766,
          longitude: 7.6585,
          distance_metres: 100,
        }),
        wrong: makeCandidate({
          commons_page_id: 2006,
          commons_file_title: 'File:Zermatt Train Station Ticket Counter.jpg',
          description: 'Train station interior in Zermatt.',
          categories: ['Zermatt railway station'],
          distance_metres: 4500,
        }),
      },
      {
        stop: {
          stop_id: 'fix_lake',
          attraction_name: 'Pangong Tso',
          stop_category: 'lake',
          region: 'Ladakh',
          country: 'India',
          latitude: 33.7595,
          longitude: 78.6674,
          search_queries: ['Pangong Tso Ladakh lake India'],
        },
        match: makeCandidate({
          commons_page_id: 2007,
          commons_file_title: 'File:Pangong Tso lake reflection Ladakh India.jpg',
          description: 'High altitude mountain lake Pangong Tso in Ladakh.',
          categories: ['Pangong Tso', 'Lakes of Ladakh'],
          latitude: 33.7595,
          longitude: 78.6674,
          distance_metres: 80,
        }),
        wrong: makeCandidate({
          commons_page_id: 2008,
          commons_file_title: 'File:Leh Airport Terminal.jpg',
          description: 'Airport building in Ladakh.',
          categories: ['Leh'],
          distance_metres: 100_000,
        }),
      },
      {
        stop: {
          stop_id: 'fix_waterfall',
          attraction_name: 'Dudhsagar Falls',
          stop_category: 'waterfall',
          region: 'Goa',
          country: 'India',
          latitude: 15.3144,
          longitude: 74.3143,
          search_queries: ['Dudhsagar Falls Goa India'],
        },
        match: makeCandidate({
          commons_page_id: 2009,
          commons_file_title: 'File:Dudhsagar Falls cascade Goa India.jpg',
          description: 'Four-tiered waterfall cascade at Dudhsagar Falls in Goa.',
          categories: ['Dudhsagar Falls', 'Waterfalls of Goa'],
          latitude: 15.3144,
          longitude: 74.3143,
          distance_metres: 40,
        }),
        wrong: makeCandidate({
          commons_page_id: 2010,
          commons_file_title: 'File:Baga Beach Goa night.jpg',
          description: 'Baga Beach nightlife in Goa.',
          categories: ['Baga Beach'],
          distance_metres: 60_000,
        }),
      },
      {
        stop: {
          stop_id: 'fix_viewpoint',
          attraction_name: 'Tiger Hill',
          stop_category: 'viewpoint',
          city: 'Darjeeling',
          country: 'India',
          latitude: 26.9949,
          longitude: 88.2849,
          search_queries: ['Tiger Hill Darjeeling sunrise viewpoint'],
        },
        match: makeCandidate({
          commons_page_id: 2011,
          commons_file_title: 'File:Tiger Hill Darjeeling sunrise panorama.jpg',
          description: 'Scenic overlook vista from Tiger Hill viewpoint in Darjeeling.',
          categories: ['Tiger Hill, Darjeeling', 'Viewpoints in West Bengal'],
          latitude: 26.9949,
          longitude: 88.2849,
          distance_metres: 25,
        }),
        wrong: makeCandidate({
          commons_page_id: 2012,
          commons_file_title: 'File:Tiger Hill Signboard Parking Lot.jpg',
          description: 'Parking lot signboard near viewpoint.',
          categories: ['Parking'],
          distance_metres: 200,
        }),
      },
      {
        stop: {
          stop_id: 'fix_building',
          attraction_name: 'Mysore Palace',
          stop_category: 'building',
          city: 'Mysuru',
          country: 'India',
          latitude: 12.3052,
          longitude: 76.6552,
          search_queries: ['Mysore Palace Mysuru facade'],
        },
        match: makeCandidate({
          commons_page_id: 2013,
          commons_file_title: 'File:Mysore Palace exterior facade Mysuru.jpg',
          description: 'Illuminated architectural exterior of Mysore Palace in Mysuru, India.',
          categories: ['Mysore Palace', 'Palaces in Karnataka'],
          latitude: 12.3052,
          longitude: 76.6552,
          distance_metres: 10,
        }),
        wrong: makeCandidate({
          commons_page_id: 2014,
          commons_file_title: 'File:Mysore Palace Floorplan Schematic.jpg',
          description: 'Architectural floorplan schematic diagram.',
          categories: ['Floor plans'],
          distance_metres: 10,
        }),
      },
    ];

    for (const fx of categoryFixtures) {
      const filtered = applyHardFilters([fx.wrong, fx.match]);
      const ranked = rankCandidates(fx.stop, filtered.eligible);
      expect(ranked[0].candidate.commons_page_id).toBe(fx.match.commons_page_id);
      const sel = selectFinalImage(fx.stop, ranked, makeEmptyTelemetry(filtered.eligible.length));
      expect(sel.status).toBe('selected');
      expect(sel.selected_image?.confidence).toBe('high');
    }
  });

  it('19. preFilterRawCandidates rejects SVG, PDF, video, animated GIF, and map/logo titles', () => {
    const rawItems: RawCommonsCandidate[] = [
      {
        commons_page_id: 1,
        commons_file_title: 'File:Jaipur_locator_map.svg',
        original_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Jaipur_locator_map.svg',
        thumbnail_url: null,
        commons_page_url: 'https://commons.wikimedia.org/wiki/File:Jaipur_locator_map.svg',
        width: 1200,
        height: 900,
        mime_type: 'image/svg+xml',
        file_size: 12000,
        revision_timestamp: null,
        sha1: 's1',
        latitude: null,
        longitude: null,
        matched_queries: ['Jaipur'],
        discovery_stages: ['stage1_text_queries'],
        extmetadata_loaded: false,
      },
      {
        commons_page_id: 2,
        commons_file_title: 'File:Brochure.pdf',
        original_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Brochure.pdf',
        thumbnail_url: null,
        commons_page_url: 'https://commons.wikimedia.org/wiki/File:Brochure.pdf',
        width: 1200,
        height: 900,
        mime_type: 'application/pdf',
        file_size: 120000,
        revision_timestamp: null,
        sha1: 's2',
        latitude: null,
        longitude: null,
        matched_queries: ['Jaipur'],
        discovery_stages: ['stage1_text_queries'],
        extmetadata_loaded: false,
      },
      {
        commons_page_id: 3,
        commons_file_title: 'File:Hawa_Mahal_Animation.gif',
        original_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Hawa_Mahal_Animation.gif',
        thumbnail_url: null,
        commons_page_url: 'https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Animation.gif',
        width: 1200,
        height: 900,
        mime_type: 'image/gif',
        file_size: 500000,
        revision_timestamp: null,
        sha1: 's3',
        latitude: null,
        longitude: null,
        matched_queries: ['Hawa Mahal'],
        discovery_stages: ['stage1_text_queries'],
        extmetadata_loaded: false,
      },
      {
        commons_page_id: 4,
        commons_file_title: 'File:Hawa_Mahal_Jaipur_2025.jpg',
        original_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Hawa_Mahal_Jaipur_2025.jpg',
        thumbnail_url: null,
        commons_page_url: 'https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur_2025.jpg',
        width: 1600,
        height: 1066,
        mime_type: 'image/jpeg',
        file_size: 400000,
        revision_timestamp: null,
        sha1: 's4',
        latitude: null,
        longitude: null,
        matched_queries: ['Hawa Mahal'],
        discovery_stages: ['stage1_text_queries'],
        extmetadata_loaded: false,
      },
    ];

    const res = preFilterRawCandidates(rawItems, DEFAULT_ENGINE_CONFIG);
    expect(res.passed.map((p) => p.commons_page_id)).toEqual([4]);
    expect(res.rejected).toHaveLength(3);
  });

  it('20. CPU technical analyzer distinguishes sharp high-contrast scenes from flat/blurred images and respects night/snow scenes', async () => {
    const w = 128;
    const h = 128;

    // Sharp checkerboard-like edges (high Laplacian variance)
    const sharpRgb = Buffer.alloc(w * h * 3);
    // Flat / severely dark crushed frame
    const flatRgb = Buffer.alloc(w * h * 3, 2);
    // Legitimate snowy bright scene with mountains/edges
    const snowRgb = Buffer.alloc(w * h * 3);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const checker = ((x >> 2) + (y >> 2)) % 2 === 0 ? 220 : 35;
        sharpRgb[i] = checker;
        sharpRgb[i + 1] = checker;
        sharpRgb[i + 2] = checker;

        const snowVal = y > h / 2 ? 235 : ((x >> 3) % 2 === 0 ? 190 : 120);
        snowRgb[i] = snowVal;
        snowRgb[i + 1] = snowVal;
        snowRgb[i + 2] = Math.min(255, snowVal + 10);
      }
    }

    const sharpPng = await sharp(sharpRgb, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    const flatPng = await sharp(flatRgb, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    const snowPng = await sharp(snowRgb, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();

    const mSharp = await analyzeImageBuffer(sharpPng, 1600, 900);
    const mFlat = await analyzeImageBuffer(flatPng, 1600, 900);
    const mSnow = await analyzeImageBuffer(snowPng, 1600, 900);

    expect(mSharp.sharpness_score).toBeGreaterThan(mFlat.sharpness_score);
    expect(mSharp.total_technical_score).toBeGreaterThan(mFlat.total_technical_score);
    expect(mSnow.exposure_score).toBeGreaterThan(1.0); // Snow landscape is NOT rejected or zeroed
    expect(mFlat.analysis_warnings.length).toBeGreaterThan(0);
  });

  it('21. enrichCandidateFromApiPage safely handles HTML extmetadata and preserves attribution', () => {
    const raw: RawCommonsCandidate = {
      commons_page_id: 999,
      commons_file_title: 'File:Hawa Mahal Jaipur.jpg',
      original_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Hawa_Mahal_Jaipur.jpg',
      thumbnail_url: null,
      commons_page_url: 'https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur.jpg',
      width: 1600,
      height: 1066,
      mime_type: 'image/jpeg',
      file_size: 400000,
      revision_timestamp: '2026-01-01T00:00:00Z',
      sha1: 'abc',
      latitude: null,
      longitude: null,
      matched_queries: ['Hawa Mahal Jaipur'],
      discovery_stages: ['stage1_text_queries'],
      extmetadata_loaded: true,
    };

    const enriched = enrichCandidateFromApiPage(
      raw,
      {
        pageid: 999,
        title: 'File:Hawa Mahal Jaipur.jpg',
        categories: [{ title: 'Category:Hawa Mahal' }],
        coordinates: [{ lat: 26.924, lon: 75.8268 }],
        imageinfo: [
          {
            url: raw.original_url,
            width: 1600,
            height: 1066,
            mime: 'image/jpeg',
            extmetadata: {
              ImageDescription: { value: '<span class="fn">Palace of Winds &amp; Hawa Mahal</span>' },
              Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Test">Alice Explorer</a>' },
              LicenseShortName: { value: 'CC BY 4.0' },
              LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' },
            },
          },
        ],
      },
      26.9239,
      75.8267
    );

    expect(enriched.description).toBe('Palace of Winds & Hawa Mahal');
    expect(enriched.creator).toBe('Alice Explorer');
    expect(enriched.licence.family).toBe('CC_BY');
    expect(enriched.licence.approved).toBe(true);
    expect(enriched.attribution.credit_text).toContain('Alice Explorer');
    expect(enriched.attribution.credit_text).toContain('CC BY 4.0');
    expect(enriched.distance_metres).toBeLessThan(30);
  });
});
