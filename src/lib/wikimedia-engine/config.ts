/**
 * @fileOverview Centralized configuration for the Wanderlabs Wikimedia Image
 * Retrieval, Filtering, Ranking and Selection Engine.
 */

import type { LicenceFamily, StopCategory } from './types';

export interface ScoringWeights {
  entity_relevance: number;
  geographic_relevance: number;
  contextual_relevance: number;
  category_relevance: number;
  technical_quality: number;
  metadata_completeness: number;
  display_suitability: number;
}

export interface WikimediaEngineConfig {
  // API & rate limiting
  commonsEndpoint: string;
  userAgent: string;
  maxConcurrency: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseBackoffMs: number;
  applyMaxlagForBackground: boolean;
  maxlagSeconds: number;
  totalRequestBudget: number;
  maxExpansionStages: number;
  processingTimeoutMs: number;

  // Retrieval & shortlisting bounds
  maxQueries: number;
  textResultsPerQuery: number;
  geoResultsLimit: number;
  maxRawCandidates: number;
  maxUniqueCandidates: number;
  minCandidatesBeforeExpansion: number;
  shortlistForExtMetadata: number;
  shortlistForPixelAnalysis: number;
  analysisThumbnailWidth: number;
  maxCategoryTraversalDepth: number;
  categoryMembersLimit: number;

  // Geo radii by stop category (metres)
  categoryRadiiMetres: Record<StopCategory, number>;
  maxExpandedGeoRadiusMetres: number;

  // Hard filtering
  minWidth: number;
  minHeight: number;
  preferredLongerDimension: number;
  saturationLongerDimension: number;
  allowedLicences: LicenceFamily[];
  allowStrictCommercialOnly: boolean;
  excludeAnimated: boolean;
  verifyCandidateUrl: boolean;
  dHashDuplicateThreshold: number;
  excludedMimeTypes: string[];
  allowedMimeTypes: string[];
  excludedTitlePatterns: RegExp[];

  // Scoring & selection
  weights: ScoringWeights;
  targetAspectRatio: number;
  targetOrientation: 'landscape' | 'portrait' | 'any';
  highConfidenceMinScore: number;
  mediumConfidenceMinScore: number;
  ambiguityMarginPoints: number;
  autoSelectMinConfidence: 'high' | 'medium';
  maxAlternatives: number;

  // Caching & versioning
  rankingAlgorithmVersion: string;
  queryVersion: string;
  apiResponseCacheTtlMs: number;
  searchCacheTtlSeconds: number;
  candidateMetadataTtlSeconds: number;
  selectedImageTtlSeconds: number;
  enableDbCache: boolean;
  enablePixelAnalysis: boolean;
}

export const DEFAULT_CATEGORY_RADII_METRES: Record<StopCategory, number> = {
  monument: 500,
  building: 300,
  viewpoint: 1500,
  waterfall: 1500,
  village: 3000,
  beach: 3000,
  mountain: 5000,
  lake: 4000,
  natural_attraction: 5000,
  general_destination: 5000,
};

export const DEFAULT_WEIGHTS: ScoringWeights = {
  entity_relevance: 35,
  geographic_relevance: 25,
  contextual_relevance: 15,
  category_relevance: 10,
  technical_quality: 10,
  metadata_completeness: 3,
  display_suitability: 2,
};

export interface CategoryDictionary {
  positive: string[];
  negative: string[];
}

export const CATEGORY_DICTIONARIES: Record<StopCategory, CategoryDictionary> = {
  monument: {
    positive: ['palace', 'historic', 'monument', 'facade', 'fort', 'memorial', 'arch', 'heritage', 'temple', 'tomb', 'citadel', 'architecture', 'mahal'],
    negative: ['hotel room', 'buffet', 'menu', 'airport terminal', 'bus station', 'interior bed', 'receipt'],
  },
  building: {
    positive: ['building', 'facade', 'architecture', 'exterior', 'hall', 'cathedral', 'church', 'mosque', 'museum', 'tower', 'palace', 'castle', 'fort', 'courtyard'],
    negative: ['floorplan', 'blueprint', 'schematic', 'diagram', 'portrait', 'selfie', 'menu'],
  },
  viewpoint: {
    positive: ['panorama', 'viewpoint', 'overlook', 'vista', 'horizon', 'scenic', 'valley', 'ridge', 'sunrise', 'sunset', 'aerial'],
    negative: ['signboard', 'parking lot', 'ticket counter', 'menu', 'indoor', 'bedroom'],
  },
  waterfall: {
    positive: ['waterfall', 'falls', 'cascade', 'river', 'stream', 'gorge', 'cliff', 'water', 'plunge'],
    negative: ['swimming pool', 'fountain pen', 'hotel lobby', 'map', 'highway'],
  },
  village: {
    positive: ['village', 'hamlet', 'settlement', 'rural', 'town', 'street', 'cottages', 'houses', 'countryside', 'valley', 'panorama'],
    negative: ['airport', 'metro station', 'skyscraper', 'shopping mall', 'highway interchange'],
  },
  beach: {
    positive: ['beach', 'coast', 'shoreline', 'seaside', 'bay', 'cove', 'sand', 'ocean', 'sea', 'lagoon', 'island'],
    negative: ['indoor pool', 'parking', 'shopping center', 'snowy peak', 'glacier'],
  },
  mountain: {
    positive: ['mountain', 'peak', 'summit', 'ridge', 'valley', 'glacier', 'alps', 'himalaya', 'pass', 'cliff', 'range', 'panorama'],
    negative: ['coral reef', 'subway', 'mall', 'hotel bedroom', 'banquet'],
  },
  lake: {
    positive: ['lake', 'lagoon', 'water', 'reflection', 'shore', 'reservoir', 'tarn', 'loch', 'mountain', 'valley'],
    negative: ['swimming pool', 'bathtub', 'highway', 'mall', 'indoor'],
  },
  natural_attraction: {
    positive: ['nature', 'landscape', 'park', 'forest', 'canyon', 'valley', 'cliff', 'cave', 'river', 'reserve', 'scenic'],
    negative: ['shopping mall', 'parking garage', 'conference room', 'ticket'],
  },
  general_destination: {
    positive: ['skyline', 'panorama', 'cityscape', 'town', 'landmark', 'historic', 'view', 'riverfront', 'landscape'],
    negative: ['receipt', 'document', 'passport', 'ticket', 'screenshot', 'diagram'],
  },
};

export const GENERIC_COMMONS_CATEGORIES = new Set([
  'tourism',
  'travel',
  'photography',
  'architecture',
  'buildings',
  'nature',
  'landscapes',
  'india',
  'europe',
  'asia',
  'featured pictures',
  'quality images',
  'valued images',
  'media needing categories',
  'self-published work',
  'taken with',
  'files from',
  'uploaded via',
  'images from',
  'cc-by',
  'cc-by-sa',
  'cc0',
  'public domain',
  'pages with maps',
  'coordinates on wikidata',
]);

/**
 * Curated competing-landmark disambiguation map for common multi-attraction hubs.
 * Used carefully alongside dynamic proper-noun detection so competing landmarks
 * are downranked only when the candidate centers the competing landmark instead of the target.
 */
export const KNOWN_COMPETING_LANDMARKS: Record<string, string[]> = {
  jaipur: ['city palace', 'amber fort', 'amer fort', 'jal mahal', 'nahargarh fort', 'jaigarh fort', 'jantar mantar', 'albert hall museum', 'birla mandir'],
  agra: ['taj mahal', 'agra fort', 'fatehpur sikri', 'itimad-ud-daulah', 'mehtab bagh'],
  delhi: ['red fort', 'qutub minar', 'humayun tomb', 'india gate', 'lotus temple', 'akshardham', 'jama masjid'],
  paris: ['eiffel tower', 'louvre', 'notre-dame', 'arc de triomphe', 'sacre-coeur', 'palace of versailles'],
  rome: ['colosseum', 'pantheon', 'trevi fountain', 'roman forum', 'st. peter basilica', 'spanish steps'],
  udaipur: ['city palace', 'lake pichola', 'jag mandir', 'fateh sagar', 'monsoon palace', 'saheliyon ki bari'],
  manali: ['rohtang pass', 'solang valley', 'hadimba temple', 'atal tunnel', 'jogini waterfall'],
  goa: ['baga beach', 'calangute beach', 'anjuna beach', 'palolem beach', 'dudhsagar falls', 'basilica of bom jesus', 'fort aguada'],
};

export const DEFAULT_ENGINE_CONFIG: WikimediaEngineConfig = {
  commonsEndpoint: 'https://commons.wikimedia.org/w/api.php',
  userAgent: 'WanderlabsImageEngine/1.0 (https://wanderlabs.in; engineering@wanderlabs.in)',
  maxConcurrency: 3,
  requestTimeoutMs: 8000,
  maxRetries: 3,
  baseBackoffMs: 400,
  applyMaxlagForBackground: true,
  maxlagSeconds: 5,
  totalRequestBudget: 30,
  maxExpansionStages: 6,
  processingTimeoutMs: 25000,

  maxQueries: 4,
  textResultsPerQuery: 30,
  geoResultsLimit: 30,
  maxRawCandidates: 100,
  maxUniqueCandidates: 35,
  minCandidatesBeforeExpansion: 6,
  shortlistForExtMetadata: 15,
  shortlistForPixelAnalysis: 5,
  analysisThumbnailWidth: 160,
  maxCategoryTraversalDepth: 1,
  categoryMembersLimit: 25,

  categoryRadiiMetres: DEFAULT_CATEGORY_RADII_METRES,
  maxExpandedGeoRadiusMetres: 10000,

  minWidth: 600,
  minHeight: 400,
  preferredLongerDimension: 1200,
  saturationLongerDimension: 2000,
  allowedLicences: ['CC0', 'PUBLIC_DOMAIN', 'CC_BY', 'CC_BY_SA'],
  allowStrictCommercialOnly: true,
  excludeAnimated: true,
  verifyCandidateUrl: true,
  dHashDuplicateThreshold: 6,
  excludedMimeTypes: [
    'image/svg+xml',
    'application/pdf',
    'video/webm',
    'video/ogg',
    'application/ogg',
    'audio/ogg',
    'audio/mpeg',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ],
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff'],
  excludedTitlePatterns: [
    /\.(svg|pdf|ogv|ogg|webm|mp4|mp3|wav|flac|djvu)$/i,
    /\b(map|locator|location_map|coat_of_arms|coat of arms|flag_of|flag of|logo|icon|emblem|seal|insignia|signature|diagram|chart|floorplan|floor_plan|blueprint|blank_map|stub)\b/i,
  ],

  weights: DEFAULT_WEIGHTS,
  targetAspectRatio: 16 / 9,
  targetOrientation: 'landscape',
  highConfidenceMinScore: 82,
  mediumConfidenceMinScore: 68,
  ambiguityMarginPoints: 5,
  autoSelectMinConfidence: 'medium',
  maxAlternatives: 14,

  rankingAlgorithmVersion: '1.0',
  queryVersion: '1.0',
  apiResponseCacheTtlMs: 3600 * 1000,
  searchCacheTtlSeconds: 7 * 86400,
  candidateMetadataTtlSeconds: 30 * 86400,
  selectedImageTtlSeconds: 14 * 86400,
  enableDbCache: true,
  enablePixelAnalysis: true,
};

export function createEngineConfig(
  overrides?: Partial<WikimediaEngineConfig>
): WikimediaEngineConfig {
  if (!overrides) return DEFAULT_ENGINE_CONFIG;
  return {
    ...DEFAULT_ENGINE_CONFIG,
    ...overrides,
    categoryRadiiMetres: {
      ...DEFAULT_ENGINE_CONFIG.categoryRadiiMetres,
      ...(overrides.categoryRadiiMetres || {}),
    },
    weights: {
      ...DEFAULT_ENGINE_CONFIG.weights,
      ...(overrides.weights || {}),
    },
  };
}

/**
 * Normalizes arbitrary stop category labels into one of the engine's canonical StopCategory keys.
 */
export function normalizeStopCategory(rawCategory?: string | null): StopCategory {
  if (!rawCategory) return 'general_destination';
  const c = rawCategory.toLowerCase().trim();
  if (/(monument|palace|fort|temple|memorial|shrine|ruins|heritage|statue|tomb)/.test(c)) return 'monument';
  if (/(building|museum|cathedral|church|mosque|tower|architecture|library|castle|opera|bridge)/.test(c)) return 'building';
  if (/(viewpoint|panorama|overlook|lookout|scenic|vista)/.test(c)) return 'viewpoint';
  if (/(waterfall|falls|cascade)/.test(c)) return 'waterfall';
  if (/(village|hamlet|town|settlement|rural)/.test(c)) return 'village';
  if (/(beach|coast|bay|cove|island|shore|sea)/.test(c)) return 'beach';
  if (/(mountain|peak|summit|glacier|pass|ridge|alps|himalaya|hill)/.test(c)) return 'mountain';
  if (/(lake|lagoon|loch|reservoir|pond)/.test(c)) return 'lake';
  if (/(natural|park|forest|canyon|valley|gorge|cave|desert|reserve|wildlife)/.test(c)) return 'natural_attraction';
  return 'general_destination';
}
