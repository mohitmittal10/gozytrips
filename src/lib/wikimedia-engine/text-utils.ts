/**
 * @fileOverview Deterministic Unicode normalization, tokenization, string similarity,
 * HTML/wikitext stripping, and Haversine geographic distance utilities.
 */

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'and', 'or',
  'by', 'from', 'near', 'view', 'views', 'photo', 'image', 'picture', 'file',
  'jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'commons', 'wikimedia',
]);

/**
 * Normalizes Unicode, strips diacritics/accents, lowercases, and collapses whitespace.
 */
export function normalizeText(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_/\\|]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a Wikimedia Commons file title (stripping "File:", extension, underscores, and case).
 */
export function normalizeCommonsTitle(fileTitle: string | null | undefined): string {
  if (!fileTitle) return '';
  const withoutPrefix = fileTitle.replace(/^File:/i, '');
  const withoutExt = withoutPrefix.replace(/\.[a-z0-9]{2,5}$/i, '');
  return normalizeText(withoutExt);
}

/**
 * Tokenizes normalized text into meaningful tokens, optionally filtering stop words.
 */
export function tokenize(input: string | null | undefined, removeStopWords = true): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter((t) => t.length > 0);
  if (!removeStopWords) return rawTokens;
  const filtered = rawTokens.filter((t) => !STOP_WORDS.has(t) && t.length > 1);
  return filtered.length > 0 ? filtered : rawTokens;
}

/**
 * Checks whether `needle` appears as a whole-word / boundary phrase inside `haystack`.
 */
export function containsExactPhrase(haystack: string, needle: string): boolean {
  const normHaystack = normalizeText(haystack);
  const normNeedle = normalizeText(needle);
  if (!normHaystack || !normNeedle) return false;
  if (normHaystack === normNeedle) return true;
  const escaped = normNeedle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(normHaystack);
}

/**
 * Computes token recall: fraction of `targetTokens` present in `candidateTokens` (with optional
 * light fuzzy matching for minor spelling variants like transliterations).
 */
export function computeTokenRecall(
  targetTokens: string[],
  candidateTokens: string[],
  allowFuzzy = true
): number {
  if (targetTokens.length === 0 || candidateTokens.length === 0) return 0;
  const uniqueTarget = Array.from(new Set(targetTokens));
  const uniqueCand = Array.from(new Set(candidateTokens));

  let matched = 0;
  for (const t of uniqueTarget) {
    if (uniqueCand.includes(t)) {
      matched += 1;
      continue;
    }
    if (allowFuzzy && t.length >= 4) {
      let bestSim = 0;
      for (const c of uniqueCand) {
        if (c.length < 4) continue;
        const sim = diceSimilarity(t, c);
        if (sim > bestSim) bestSim = sim;
      }
      if (bestSim >= 0.82) {
        matched += bestSim * 0.85;
      }
    }
  }
  return Math.min(1, matched / uniqueTarget.length);
}

/**
 * Computes ordered bigram/partial-phrase overlap between target and candidate token sequences.
 */
export function computeOrderedPhraseScore(target: string, candidate: string): number {
  const tTokens = tokenize(target, true);
  const cTokens = tokenize(candidate, true);
  if (tTokens.length === 0 || cTokens.length === 0) return 0;
  if (containsExactPhrase(candidate, target)) return 1;

  if (tTokens.length === 1) {
    return cTokens.includes(tTokens[0]) ? 1 : 0;
  }

  // Ordered subsequence match ratio
  let tIdx = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  for (const cTok of cTokens) {
    if (tIdx < tTokens.length && cTok === tTokens[tIdx]) {
      tIdx++;
      consecutive++;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
  }

  const orderedRatio = tIdx / tTokens.length;
  const contigRatio = maxConsecutive / tTokens.length;
  return Math.max(orderedRatio * 0.85, contigRatio);
}

/**
 * Bigram Sorensen-Dice string similarity in [0, 1].
 */
export function diceSimilarity(a: string, b: string): number {
  const s1 = normalizeText(a);
  const s2 = normalizeText(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;

  const bigrams1 = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams1.set(bg, (bigrams1.get(bg) || 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams1.get(bg) || 0;
    if (count > 0) {
      bigrams1.set(bg, count - 1);
      intersection++;
    }
  }

  return (2 * intersection) / (s1.length - 1 + (s2.length - 1));
}

/**
 * Strips HTML tags and decodes common entities from Wikimedia extmetadata strings.
 */
export function stripHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Calculates great-circle distance in metres between two WGS-84 coordinates via Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6_371_000; // Earth mean radius in metres
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}
