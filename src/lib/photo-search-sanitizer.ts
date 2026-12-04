/**
 * @fileOverview Utilities to strip transit, transport, and logistics noise from
 * itinerary photo search terms so image retrieval targets real destinations and landmarks.
 */

const TRANSIT_NOISE_SOURCE =
  '\\b(?:' +
  [
    'transit',
    'intercity',
    'outbound',
    'inbound',
    'return\\s+leg',
    'departure\\s+leg',
    'arrival\\s+leg',
    'transit\\s+leg',
    'en\\s+route',
    'commut(?:e|ing)',
    'journey',
    'transfer(?:ring)?',
    'shuttle',
    'cab',
    'taxi',
    'bus\\s+stand',
    'railway\\s+station',
    'train\\s+station',
    'airport',
    'flight',
    'pick[- ]?up',
    'drop[- ]?off',
    'check[- ]?in',
    'check[- ]?out',
    'overnight',
    'settling\\s+in',
    'depart(?:ure|ing)?',
    'arriv(?:al|e|ing)',
    'travel\\s+day',
  ].join('|') +
  ')\\b';

const TRANSIT_NOISE_REGEX = new RegExp(TRANSIT_NOISE_SOURCE, 'i');
const TRANSIT_NOISE_GLOBAL = new RegExp(TRANSIT_NOISE_SOURCE, 'gi');
const RETURN_LEG_REGEX = /^\s*return(?:\s+to\b|\s*$)/i;

const PHOTO_META_NOISE_REGEX =
  /\b(?:photos?|images?|pictures?|pics?|wallpapers?|4k|hd|uhd|aesthetic|cinematic|stunning|beautiful)\b/gi;
const LEADING_IMPERATIVE_REGEX =
  /^\s*(?:show(?:\s+me)?|change|replace|update|fetch|use|find|get)\b/i;

/**
 * Returns true if the text contains transit, transfer, or departure/arrival logistics wording.
 */
export function containsTransitNoise(text: string | null | undefined): boolean {
  if (!text) return false;
  return TRANSIT_NOISE_REGEX.test(text) || RETURN_LEG_REGEX.test(text);
}

/**
 * Cleans punctuation, parenthetical transit tags, and dangling connectors after noise removal.
 */
function collapseCleanedText(raw: string): string {
  let prev = '';
  let current = raw;
  while (current !== prev) {
    prev = current;
    current = current
      .replace(/\(\s*\)/g, ' ')
      .replace(/^[\s,;:–—/|&-]+|[\s,;:–—/|&-]+$/g, '')
      .replace(/^(?:to|from|via|by|at|in|on|for|with|and|or|of)\b/i, '')
      .replace(/\b(?:to|from|via|by|at|in|on|for|with|and|or|of)$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return current;
}

/**
 * Strips transit/logistics words and transit parentheticals from a photo search phrase.
 */
export function stripTransitNoise(raw: string | null | undefined): string {
  if (!raw) return '';

  // Remove parenthetical annotations containing transit/arrival/departure words (e.g. "(Transit)")
  let cleaned = raw.replace(/\(([^)]*)\)/g, (full, inner: string) =>
    containsTransitNoise(inner) || /\breturn\b/i.test(inner) ? ' ' : full
  );

  // Strip "return to ..." / standalone "return" in logistics phrases
  cleaned = cleaned.replace(/\breturn(?:ing)?\s+to\b/gi, ' ').replace(/\breturn\b/gi, ' ');
  cleaned = cleaned.replace(TRANSIT_NOISE_GLOBAL, ' ');
  cleaned = cleaned.replace(LEADING_IMPERATIVE_REGEX, ' ');
  cleaned = cleaned.replace(PHOTO_META_NOISE_REGEX, ' ');

  return collapseCleanedText(cleaned);
}

/**
 * Normalizes a photo search term for itinerary days or attractions, ensuring transit/logistics
 * phrases never leak into Wikimedia/Wikipedia queries and fall back to the real destination.
 */
export function sanitizePhotoSearchTerm(
  rawTerm: string | null | undefined,
  fallbackDestination?: string | null
): string {
  const cleanFallback = stripTransitNoise(fallbackDestination || '');
  const trimmed = (rawTerm || '').trim();
  if (!trimmed) return cleanFallback;

  const isReturnPhrase = RETURN_LEG_REGEX.test(trimmed);
  const hasTransit = containsTransitNoise(trimmed);

  // Return-home legs ("Return to Delhi (Transit)") should display the trip destination if available.
  if (isReturnPhrase && cleanFallback) {
    return cleanFallback;
  }

  // On explicit transit legs formatted as "<Origin> to <Destination> (Transit)", prefer "<Destination>".
  if (hasTransit) {
    const withoutParens = trimmed.replace(/\([^)]*\)/g, ' ').trim();
    const routeMatch = withoutParens.match(/^.+?\bto\b\s+(.+)$/i);
    if (routeMatch && routeMatch[1]) {
      const destSide = stripTransitNoise(routeMatch[1]);
      if (destSide.length >= 2) {
        return destSide;
      }
    }
  }

  const stripped = stripTransitNoise(trimmed);
  if (stripped.length >= 2) {
    return stripped;
  }

  return cleanFallback;
}

/**
 * Filters transit-heavy clauses out of a semicolon/newline-delimited stop description
 * so query planners focus on sightseeing highlights rather than pickup/transfer steps.
 */
export function stripTransitFromDescription(description: string | null | undefined): string {
  if (!description) return '';
  const parts = description
    .split(/[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const nonTransitParts = parts.filter((part) => !containsTransitNoise(part));
  const selected = nonTransitParts.length > 0 ? nonTransitParts : parts.map(stripTransitNoise);

  return selected.filter(Boolean).join('; ').trim();
}

/**
 * Sanitizes an array of Wikimedia search query strings, removing transit terms and
 * falling back to the destination if every generated query was transit-only.
 */
export function sanitizeSearchQueries(
  queries: string[],
  fallbackDestination?: string | null
): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of queries) {
    const candidate = sanitizePhotoSearchTerm(raw, '');
    if (!candidate || candidate.length < 2) continue;
    const key = candidate.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(candidate);
    }
  }

  if (cleaned.length === 0) {
    const fallback = stripTransitNoise(fallbackDestination || '');
    if (fallback.length >= 2) {
      cleaned.push(fallback);
    }
  }

  return cleaned;
}

export interface ImageSelectionLike {
  status?: string;
  selected_image?: {
    image_url?: string;
    thumbnail_url?: string;
    confidence?: string | null;
    score?: number | null;
  } | null;
  alternatives?: Array<{
    image_url?: string;
    thumbnail_url?: string;
    confidence?: string | null;
    score?: number | null;
    attribution?: any;
  }>;
  attribution?: any;
}

/**
 * Picks the verified image from a Wikimedia selection response, preferring a
 * verified high/medium-confidence alternative when regenerating over `previousUrl`.
 */
export function pickVerifiedImageFromSelection(
  res: ImageSelectionLike | null | undefined,
  previousUrl?: string | null
): {
  url: string | undefined;
  confidence: string | null;
  score: number | null;
  attribution: any;
} {
  if (!res || res.status !== 'selected' || !res.selected_image) {
    return { url: undefined, confidence: null, score: null, attribution: null };
  }

  const primaryUrl = res.selected_image.thumbnail_url || res.selected_image.image_url;
  if (previousUrl && primaryUrl === previousUrl && Array.isArray(res.alternatives)) {
    const freshAlt = res.alternatives.find((alt) => {
      const altUrl = alt.thumbnail_url || alt.image_url;
      return (
        Boolean(altUrl) &&
        altUrl !== previousUrl &&
        (alt.confidence === 'high' || alt.confidence === 'medium')
      );
    });
    if (freshAlt) {
      return {
        url: freshAlt.thumbnail_url || freshAlt.image_url,
        confidence: freshAlt.confidence ?? null,
        score: freshAlt.score ?? null,
        attribution: freshAlt.attribution ?? res.attribution ?? null,
      };
    }
  }

  return {
    url: primaryUrl || undefined,
    confidence: res.selected_image.confidence ?? null,
    score: res.selected_image.score ?? null,
    attribution: res.attribution ?? null,
  };
}
