/**
 * @fileOverview Deterministic 100-point image ranking engine (Sections 7 & 12).
 *
 * Weights (configurable, default summing to 100):
 * - 7A. Entity & Name Relevance:        35 pts
 * - 7B. Geographical Relevance:         25 pts
 * - 7C. Contextual Relevance:           15 pts
 * - 7D. Wikimedia Category Relevance:   10 pts
 * - 7E. Technical Image Quality:        10 pts (Resolution 4, Sharpness 3, Exposure 2, Artifacts 1)
 * - 7F. Metadata Completeness:           3 pts
 * - 7G. Display Aspect-Ratio Suitability:2 pts
 *
 * All scores and reasons are strictly deterministic, explainable from actual
 * metadata, and independent of API retrieval order.
 */

import {
  CATEGORY_DICTIONARIES,
  DEFAULT_ENGINE_CONFIG,
  GENERIC_COMMONS_CATEGORIES,
  KNOWN_COMPETING_LANDMARKS,
  normalizeStopCategory,
  type WikimediaEngineConfig,
} from './config';
import { computeResolutionScore } from './image-processor';
import {
  computeOrderedPhraseScore,
  computeTokenRecall,
  containsExactPhrase,
  normalizeCommonsTitle,
  normalizeText,
  tokenize,
} from './text-utils';
import type {
  ConfidenceLevel,
  EnrichedCommonsCandidate,
  EngineStopInput,
  RankedImageCandidate,
  ScoreBreakdown,
  StopCategory,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundScore(val: number): number {
  return Number(val.toFixed(2));
}

/**
 * Computes field-specific Entity & Name Relevance (0..35) without double-counting
 * repeated occurrences of the same token across multiple fields.
 */
function scoreEntityRelevance(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  maxWeight: number
): {
  score: number;
  strength: 'strong' | 'moderate' | 'weak' | 'none';
  matchedAttractionExact: boolean;
  matchedLocationInTitle: boolean;
  reasons: string[];
  warnings: string[];
} {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const titleText = normalizeCommonsTitle(cand.commons_file_title);
  const origFileText = normalizeCommonsTitle(cand.original_file_name);
  const objectNameText = normalizeText(cand.object_name);
  const descText = normalizeText(cand.description);
  const catText = normalizeText(cand.categories.join(' '));

  const titleTokens = tokenize(titleText);
  const origTokens = tokenize(origFileText);
  const objTokens = tokenize(objectNameText);
  const descTokens = tokenize(descText);
  const catTokens = tokenize(catText);

  const primaryTargets = [
    stop.attraction_name,
    stop.local_name || '',
    ...(stop.known_aliases || []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const locationTerms = [
    stop.locality,
    stop.city,
    stop.region,
    stop.country,
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);

  // Measure attraction-specific match separately per field (take max across names/aliases so aliases help without inflating)
  let bestTitleAttraction = 0;
  let bestObjAttraction = 0;
  let bestDescAttraction = 0;
  let bestCatAttraction = 0;
  let matchedAttractionExact = false;

  for (const name of primaryTargets) {
    const tNorm = normalizeText(name);
    if (!tNorm) continue;
    const tTokens = tokenize(name);
    if (tTokens.length === 0) continue;

    // File title / original filename
    const titleExact = containsExactPhrase(titleText, tNorm) || containsExactPhrase(origFileText, tNorm);
    const titleOrdered = Math.max(
      computeOrderedPhraseScore(name, titleText),
      computeOrderedPhraseScore(name, origFileText)
    );
    const titleRecall = Math.max(
      computeTokenRecall(tTokens, titleTokens),
      computeTokenRecall(tTokens, origTokens)
    );
    const titleVal = titleExact ? 1.0 : Math.max(titleOrdered * 0.9, titleRecall * 0.78);
    if (titleExact) matchedAttractionExact = true;
    bestTitleAttraction = Math.max(bestTitleAttraction, titleVal);

    // Object name
    if (objectNameText) {
      const objExact = containsExactPhrase(objectNameText, tNorm);
      const objRecall = computeTokenRecall(tTokens, objTokens);
      const objVal = objExact ? 1.0 : objRecall * 0.8;
      if (objExact) matchedAttractionExact = true;
      bestObjAttraction = Math.max(bestObjAttraction, objVal);
    }

    // Description
    if (descText) {
      const descExact = containsExactPhrase(descText, tNorm);
      const descRecall = computeTokenRecall(tTokens, descTokens);
      const descVal = descExact ? 1.0 : descRecall * 0.7;
      if (descExact) matchedAttractionExact = true;
      bestDescAttraction = Math.max(bestDescAttraction, descVal);
    }

    // Categories
    if (catText) {
      const catExact = containsExactPhrase(catText, tNorm);
      const catRecall = computeTokenRecall(tTokens, catTokens);
      const catVal = catExact ? 1.0 : catRecall * 0.75;
      if (catExact) matchedAttractionExact = true;
      bestCatAttraction = Math.max(bestCatAttraction, catVal);
    }
  }

  // Unique Attraction Signal (27 out of 35 points reserved for exact attraction identity, NOT city/country!)
  // Uses best primary field + small supporting bonus from independent fields (never simple sum that rewards spam)
  const primaryFieldSignal = Math.max(bestTitleAttraction, bestObjAttraction);
  const supportingSignal = Math.max(bestDescAttraction, bestCatAttraction);
  const combinedAttractionSignal = clamp(
    primaryFieldSignal * 0.78 + supportingSignal * 0.22 + (primaryFieldSignal >= 0.95 && supportingSignal >= 0.8 ? 0.05 : 0),
    0,
    1
  );

  // If the primary attraction is completely absent from title & object_name and only weakly in desc, cap attraction score
  const attractionPoints = combinedAttractionSignal * 27;

  // Location context (max 8 out of 35 points) — only full value when attraction also has some match,
  // preventing a generic "Jaipur historical buildings.jpg" from getting a high entity score!
  const allCombinedTokens = Array.from(
    new Set([...titleTokens, ...objTokens, ...descTokens, ...catTokens])
  );
  let locationMatchedCount = 0;
  let locationDistinctChecked = 0;
  let matchedLocationInTitle = false;

  for (const loc of locationTerms) {
    const locTokens = tokenize(loc);
    if (locTokens.length === 0) continue;
    locationDistinctChecked++;
    const inAny = computeTokenRecall(locTokens, allCombinedTokens, true) >= 0.85;
    if (inAny) {
      locationMatchedCount++;
      if (computeTokenRecall(locTokens, titleTokens, true) >= 0.85) {
        matchedLocationInTitle = true;
      }
    }
  }

  const rawLocRatio = locationDistinctChecked > 0 ? locationMatchedCount / locationDistinctChecked : 0;
  // Cap generic location contribution when attraction identity itself is weak
  const locGate = combinedAttractionSignal >= 0.5 ? 1.0 : combinedAttractionSignal >= 0.2 ? 0.55 : 0.35;
  const locationPoints = rawLocRatio * 8 * locGate;

  // Check if attraction is distinct from city (e.g. "Hawa Mahal" vs "Jaipur") and candidate only matches city
  const normAttraction = normalizeText(stop.attraction_name);
  const normCity = normalizeText(stop.city);
  const isSpecificAttraction = normAttraction && normCity && normAttraction !== normCity;

  let rawTotal = attractionPoints + locationPoints;
  if (isSpecificAttraction && bestTitleAttraction < 0.3 && bestObjAttraction < 0.3 && bestCatAttraction < 0.4) {
    // Generic city-only or unrelated attraction in same city
    rawTotal = Math.min(rawTotal, 12);
    warnings.push('Attraction name missing from file title, object name, and categories');
  }

  const scaledScore = roundScore((rawTotal / 35) * maxWeight);

  if (bestTitleAttraction >= 0.95) {
    reasons.push('Exact attraction name match in file title');
  } else if (bestObjAttraction >= 0.9) {
    reasons.push('Exact attraction name match in object metadata');
  } else if (combinedAttractionSignal >= 0.65) {
    reasons.push('Strong attraction name overlap across metadata');
  } else if (bestDescAttraction >= 0.6) {
    reasons.push('Attraction name referenced in image description');
  }

  if (matchedLocationInTitle) {
    reasons.push('Location context matched in file title');
  } else if (locationMatchedCount > 0) {
    reasons.push('Location context matched in metadata');
  }

  let strength: 'strong' | 'moderate' | 'weak' | 'none' = 'none';
  if (combinedAttractionSignal >= 0.72 && (matchedAttractionExact || bestTitleAttraction >= 0.7)) {
    strength = 'strong';
  } else if (combinedAttractionSignal >= 0.45) {
    strength = 'moderate';
  } else if (combinedAttractionSignal >= 0.15 || locationMatchedCount > 0) {
    strength = 'weak';
  }

  return {
    score: clamp(scaledScore, 0, maxWeight),
    strength,
    matchedAttractionExact,
    matchedLocationInTitle,
    reasons,
    warnings,
  };
}

/**
 * 7B. Geographical Relevance (0..25) using Haversine distance and category radius bands.
 */
function scoreGeographicRelevance(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  category: StopCategory,
  config: WikimediaEngineConfig,
  maxWeight: number,
  entityStrength: 'strong' | 'moderate' | 'weak' | 'none',
  entityScoreRatio: number
): {
  score: number;
  hasGeoMatch: boolean;
  isGeoContradiction: boolean;
  reasons: string[];
  warnings: string[];
} {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const hasStopCoords = typeof stop.latitude === 'number' && typeof stop.longitude === 'number';
  const hasCandCoords = typeof cand.latitude === 'number' && typeof cand.longitude === 'number';

  if (!hasStopCoords || !hasCandCoords || cand.distance_metres === null) {
    // Missing coordinates are treated as unknown (not evidence of inaccuracy):
    // allow textual relevance to carry moderate/strong matches into Medium Confidence,
    // while keeping verified geotagged matches significantly higher.
    const unknownBase =
      entityStrength === 'strong' || entityStrength === 'moderate'
        ? clamp(entityScoreRatio * 12, 0, 12)
        : 0;
    return {
      score: roundScore((unknownBase / 25) * maxWeight),
      hasGeoMatch: false,
      isGeoContradiction: false,
      reasons: [],
      warnings: !hasStopCoords
        ? []
        : ['Candidate lacks geographic coordinates; scored on textual and category signals'],
    };
  }

  const radius = config.categoryRadiiMetres[category] || 5000;
  const dist = cand.distance_metres;
  const ratio = dist / radius;

  let baseScore = 0;
  if (ratio <= 0.05) baseScore = 25;
  else if (ratio <= 0.15) baseScore = 22;
  else if (ratio <= 0.35) baseScore = 18;
  else if (ratio <= 0.6) baseScore = 12;
  else if (ratio <= 1.0) baseScore = 6;
  else baseScore = 0;

  const scaled = roundScore((baseScore / 25) * maxWeight);

  if (baseScore >= 18) {
    reasons.push(`Coordinates within ${dist}m of target (${Math.round(ratio * 100)}% of ${radius}m radius)`);
  } else if (baseScore > 0) {
    reasons.push(`Coordinates within ${radius}m search radius (${dist}m away)`);
  } else {
    warnings.push(`Candidate coordinates are ${dist}m away (outside ${radius}m category radius)`);
  }

  // Severe geographic contradiction if > 10x radius (e.g. > 50 km away for a monument)
  const isGeoContradiction = dist > Math.max(radius * 10, 25_000);

  return {
    score: clamp(scaled, 0, maxWeight),
    hasGeoMatch: baseScore >= 12,
    isGeoContradiction,
    reasons,
    warnings,
  };
}

/**
 * 7C. Contextual Relevance (0..15) using stop-category dictionaries, description keywords,
 * and careful negative/competing-landmark detection.
 */
function scoreContextualRelevance(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  category: StopCategory,
  maxWeight: number
): {
  score: number;
  hasCompetingLandmarkContradiction: boolean;
  reasons: string[];
  warnings: string[];
} {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const dict = CATEGORY_DICTIONARIES[category] || CATEGORY_DICTIONARIES.general_destination;
  const titleAndObj = normalizeText(`${normalizeCommonsTitle(cand.commons_file_title)} ${cand.object_name || ''}`);
  const descAndCats = normalizeText(`${cand.description || ''} ${cand.categories.join(' ')}`);
  const fullText = `${titleAndObj} ${descAndCats}`.trim();
  const fullTokens = tokenize(fullText);

  // Positive category keyword matches (supports singular/plural forms like valley/valleys, mountain/mountains)
  let posHits = 0;
  for (const kw of dict.positive) {
    const kNorm = normalizeText(kw);
    const kPlural = kNorm.endsWith('s') ? kNorm : `${kNorm}s`;
    if (
      containsExactPhrase(fullText, kNorm) ||
      containsExactPhrase(fullText, kPlural) ||
      fullTokens.includes(kNorm) ||
      fullTokens.includes(kPlural)
    ) {
      posHits++;
    }
  }

  // Description keyword overlap from stop_description
  const descKeywords = tokenize(stop.stop_description || '', true).filter((t) => t.length >= 4);
  const stopDescOverlap =
    descKeywords.length > 0 ? computeTokenRecall(descKeywords.slice(0, 12), fullTokens, false) : 0;

  let baseScore = Math.min(10, posHits * 3.5) + stopDescOverlap * 5;

  // Negative non-travel terms (hotel room, menu, receipt, blueprint, etc.)
  let negHits = 0;
  for (const neg of dict.negative) {
    if (containsExactPhrase(titleAndObj, neg)) {
      negHits += 2;
    } else if (containsExactPhrase(descAndCats, neg)) {
      negHits += 1;
    }
  }
  if (negHits > 0) {
    baseScore -= Math.min(9, negHits * 3);
    warnings.push('Image metadata contains off-context keywords for stop category');
  }

  // Competing landmark disambiguation (e.g. City Palace / Amber Fort when target is Hawa Mahal)
  const targetNames = [stop.attraction_name, stop.local_name || '', ...(stop.known_aliases || [])]
    .map((s) => normalizeText(s))
    .filter(Boolean);
  const cityKey = normalizeText(stop.city || stop.destination_name || '');
  const knownCompetitors = KNOWN_COMPETING_LANDMARKS[cityKey] || [];

  let hasCompetingLandmarkContradiction = false;
  const targetPresentInTitle = targetNames.some((t) => containsExactPhrase(titleAndObj, t));

  if (!targetPresentInTitle && knownCompetitors.length > 0) {
    for (const comp of knownCompetitors) {
      const compNorm = normalizeText(comp);
      if (targetNames.some((t) => t === compNorm || t.includes(compNorm))) continue;

      if (containsExactPhrase(titleAndObj, compNorm)) {
        // Title/object_name explicitly depicts a DIFFERENT landmark in the same city!
        baseScore -= 12;
        hasCompetingLandmarkContradiction = true;
        warnings.push(`Title depicts competing landmark "${comp}" instead of "${stop.attraction_name}"`);
        break;
      }
      // Note: Do NOT heavily penalize if another landmark is only mentioned in description as nearby context!
    }
  }

  if (posHits >= 2) {
    reasons.push(`Contextual match for ${category.replace('_', ' ')} category`);
  }

  const scaled = roundScore((clamp(baseScore, 0, 15) / 15) * maxWeight);
  return {
    score: clamp(scaled, 0, maxWeight),
    hasCompetingLandmarkContradiction,
    reasons,
    warnings,
  };
}

/**
 * 7D. Wikimedia Category Relevance (0..10), excluding generic Commons categories.
 */
function scoreCategoryRelevance(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  category: StopCategory,
  maxWeight: number
): {
  score: number;
  hasSpecificAttractionCategory: boolean;
  reasons: string[];
} {
  if (!cand.categories || cand.categories.length === 0) {
    return { score: 0, hasSpecificAttractionCategory: false, reasons: [] };
  }

  const reasons: string[] = [];
  const targetNames = [stop.attraction_name, stop.local_name || '', ...(stop.known_aliases || [])]
    .map((s) => normalizeText(s))
    .filter(Boolean);
  const locNames = [stop.locality, stop.city, stop.region].map((s) => normalizeText(s)).filter(Boolean);
  const dictPos = (CATEGORY_DICTIONARIES[category]?.positive || []).map((k) => normalizeText(k));

  let exactAttractionCats = 0;
  let partialAttractionCats = 0;
  let locationTypeCats = 0;

  for (const rawCat of cand.categories) {
    const cNorm = normalizeText(rawCat);
    if (!cNorm) continue;

    // Skip generic Commons categories
    if (
      GENERIC_COMMONS_CATEGORIES.has(cNorm) ||
      Array.from(GENERIC_COMMONS_CATEGORIES).some((g) => cNorm === g || cNorm.startsWith(`${g} `))
    ) {
      continue;
    }

    const matchesExactName = targetNames.some((t) => containsExactPhrase(cNorm, t));
    if (matchesExactName) {
      exactAttractionCats++;
      continue;
    }

    const targetTokens = tokenize(stop.attraction_name);
    const catTokens = tokenize(cNorm);
    if (targetTokens.length > 0 && computeTokenRecall(targetTokens, catTokens, true) >= 0.7) {
      partialAttractionCats++;
      continue;
    }

    const hasLoc = locNames.some((l) => containsExactPhrase(cNorm, l));
    const hasType = dictPos.some((k) => containsExactPhrase(cNorm, k));
    if (hasLoc && hasType) {
      locationTypeCats++;
    }
  }

  let base = 0;
  if (exactAttractionCats > 0) {
    base = 7 + Math.min(3, exactAttractionCats);
    reasons.push('Matched exact attraction Wikimedia Commons category');
  } else if (partialAttractionCats > 0) {
    base = 5 + Math.min(2.5, partialAttractionCats * 1.5);
    reasons.push('Matched partial attraction Wikimedia Commons category');
  } else if (locationTypeCats > 0) {
    base = Math.min(4.5, locationTypeCats * 2);
    reasons.push('Matched location-specific Commons category');
  }

  const scaled = roundScore((clamp(base, 0, 10) / 10) * maxWeight);
  return {
    score: clamp(scaled, 0, maxWeight),
    hasSpecificAttractionCategory: exactAttractionCats > 0 || partialAttractionCats > 0,
    reasons,
  };
}

/**
 * 7E. Technical Image Quality (0..10): Resolution (4) + Sharpness (3) + Exposure (2) + Artifacts (1).
 */
function scoreTechnicalQuality(
  cand: EnrichedCommonsCandidate,
  config: WikimediaEngineConfig,
  maxWeight: number
): { score: number; reasons: string[]; warnings: string[] } {
  const reasons: string[] = [];
  const warnings: string[] = [];

  let baseScore: number;
  if (cand.quality_metrics) {
    baseScore = cand.quality_metrics.total_technical_score;
    warnings.push(...cand.quality_metrics.analysis_warnings);
  } else {
    const resScore = computeResolutionScore(cand.width, cand.height, config);
    baseScore = resScore + 1.5 + 1.2 + 0.7; // neutral defaults when pixel scan omitted
  }

  const longer = Math.max(cand.width, cand.height);
  if (longer >= config.preferredLongerDimension) {
    reasons.push(`High image resolution (${cand.width}x${cand.height})`);
  } else if (longer < 800) {
    warnings.push(`Modest resolution (${cand.width}x${cand.height} below preferred ${config.preferredLongerDimension}px)`);
  }

  const scaled = roundScore((clamp(baseScore, 0, 10) / 10) * maxWeight);
  return {
    score: clamp(scaled, 0, maxWeight),
    reasons,
    warnings,
  };
}

/**
 * 7F. Metadata Completeness (0..3).
 */
function scoreMetadataCompleteness(
  cand: EnrichedCommonsCandidate,
  maxWeight: number
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let base = 0;

  const cleanTitle = normalizeCommonsTitle(cand.commons_file_title);
  if (cleanTitle && !/^(img|dsc|pxl|dscn|photo)\s*\d+$/i.test(cleanTitle)) base += 0.5;
  if (cand.description && cand.description.length >= 12) base += 0.5;
  if (cand.creator && cand.creator !== 'Wikimedia Commons contributor') base += 0.5;
  if (typeof cand.latitude === 'number' && typeof cand.longitude === 'number') base += 0.5;
  if (cand.categories && cand.categories.length > 0) base += 0.5;
  if (cand.licence.approved) {
    base += 0.5;
    reasons.push(`Valid approved licence (${cand.licence.raw_name || cand.licence.family})`);
  }

  const scaled = roundScore((clamp(base, 0, 3) / 3) * maxWeight);
  return { score: clamp(scaled, 0, maxWeight), reasons };
}

/**
 * 7G. Display Aspect-Ratio Suitability (0..2) against target ratio & orientation.
 */
function scoreDisplaySuitability(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  config: WikimediaEngineConfig,
  maxWeight: number
): { score: number; warnings: string[] } {
  const warnings: string[] = [];
  if (cand.width <= 0 || cand.height <= 0) return { score: 0, warnings };

  const actualRatio = cand.width / cand.height;
  const targetRatio = stop.target_aspect_ratio ?? config.targetAspectRatio;
  const orientation = stop.target_orientation ?? config.targetOrientation;

  // Orientation mismatch penalty when landscape or portrait is explicitly expected
  if (orientation === 'landscape' && actualRatio < 0.9) {
    warnings.push('Portrait orientation may require cropping in 16:9 landscape container');
    return { score: roundScore(0.35 * (maxWeight / 2)), warnings };
  }
  if (orientation === 'portrait' && actualRatio > 1.15) {
    warnings.push('Landscape orientation may require cropping in portrait container');
    return { score: roundScore(0.35 * (maxWeight / 2)), warnings };
  }

  // Ratio closeness: 1.0 when exact match, decays smoothly as cropping distortion grows
  const ratioDiff = Math.abs(Math.log(actualRatio / targetRatio));
  const base = Math.max(0, 2 - ratioDiff * 1.8);

  if (actualRatio > 3.2 || actualRatio < 0.35) {
    warnings.push('Extreme panoramic or narrow aspect ratio');
  }

  return { score: clamp(roundScore((base / 2) * maxWeight), 0, maxWeight), warnings };
}

/**
 * Scores a single eligible candidate deterministically on the 0..100 scale.
 */
export function rankSingleCandidate(
  stop: EngineStopInput,
  cand: EnrichedCommonsCandidate,
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): RankedImageCandidate {
  const category = normalizeStopCategory(stop.stop_category);
  const w = config.weights;

  const entity = scoreEntityRelevance(stop, cand, w.entity_relevance);
  const entityRatio = w.entity_relevance > 0 ? entity.score / w.entity_relevance : 0;
  const geo = scoreGeographicRelevance(
    stop,
    cand,
    category,
    config,
    w.geographic_relevance,
    entity.strength,
    entityRatio
  );
  const context = scoreContextualRelevance(stop, cand, category, w.contextual_relevance);
  const cat = scoreCategoryRelevance(stop, cand, category, w.category_relevance);
  const tech = scoreTechnicalQuality(cand, config, w.technical_quality);
  const meta = scoreMetadataCompleteness(cand, w.metadata_completeness);
  const display = scoreDisplaySuitability(stop, cand, config, w.display_suitability);

  const scores: ScoreBreakdown = {
    entity_relevance: entity.score,
    geographic_relevance: geo.score,
    contextual_relevance: context.score,
    category_relevance: cat.score,
    technical_quality: tech.score,
    metadata_completeness: meta.score,
    display_suitability: display.score,
  };

  let totalScore =
    scores.entity_relevance +
    scores.geographic_relevance +
    scores.contextual_relevance +
    scores.category_relevance +
    scores.technical_quality +
    scores.metadata_completeness +
    scores.display_suitability;

  // Safeguard: an irrelevant or competing-landmark image must NEVER beat relevant candidates via resolution/quality alone
  if (context.hasCompetingLandmarkContradiction) {
    totalScore = Math.min(totalScore, 45);
  } else if (entity.strength === 'none') {
    totalScore = Math.min(totalScore, 48);
  } else if (entity.strength === 'weak' && !geo.hasGeoMatch && !cat.hasSpecificAttractionCategory) {
    totalScore = Math.min(totalScore, 62);
  }

  totalScore = roundScore(clamp(totalScore, 0, 100));

  const corroboratingSignals: string[] = [];
  if (geo.hasGeoMatch) corroboratingSignals.push('geographic_match');
  if (cat.hasSpecificAttractionCategory) corroboratingSignals.push('exact_category');
  if (entity.matchedLocationInTitle) corroboratingSignals.push('location_in_title');
  if (context.score >= w.contextual_relevance * 0.5) corroboratingSignals.push('contextual_match');

  const contradictorySignals: string[] = [];
  if (context.hasCompetingLandmarkContradiction) contradictorySignals.push('competing_landmark_in_title');
  if (geo.isGeoContradiction) contradictorySignals.push('distant_coordinates');

  // Preliminary confidence (finalized alongside runner-up check in selection-engine)
  let confidence: ConfidenceLevel = 'low';
  if (
    totalScore >= config.highConfidenceMinScore &&
    entity.strength === 'strong' &&
    (geo.hasGeoMatch || cat.hasSpecificAttractionCategory) &&
    contradictorySignals.length === 0
  ) {
    confidence = 'high';
  } else if (
    totalScore >= config.mediumConfidenceMinScore &&
    (entity.strength === 'strong' || entity.strength === 'moderate') &&
    contradictorySignals.length === 0
  ) {
    confidence = 'medium';
  } else {
    confidence = 'low';
  }

  const reasons = Array.from(
    new Set([...entity.reasons, ...geo.reasons, ...context.reasons, ...cat.reasons, ...tech.reasons, ...meta.reasons])
  );
  const warnings = Array.from(
    new Set([...entity.warnings, ...geo.warnings, ...context.warnings, ...tech.warnings, ...display.warnings])
  );

  return {
    candidate: cand,
    file_title: cand.commons_file_title,
    total_score: totalScore,
    confidence,
    scores,
    entity_match_strength: entity.strength,
    corroborating_signals: corroboratingSignals,
    contradictory_signals: contradictorySignals,
    reasons,
    warnings,
    attribution: cand.attribution,
  };
}

/**
 * Ranks all eligible candidates deterministically. Tie-breaking uses page ID so
 * output order is 100% invariant to API retrieval order.
 */
export function rankCandidates(
  stop: EngineStopInput,
  candidates: EnrichedCommonsCandidate[],
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): RankedImageCandidate[] {
  const ranked = candidates.map((c) => rankSingleCandidate(stop, c, config));
  ranked.sort((a, b) => {
    if (b.total_score !== a.total_score) return b.total_score - a.total_score;
    if (b.scores.entity_relevance !== a.scores.entity_relevance) {
      return b.scores.entity_relevance - a.scores.entity_relevance;
    }
    return a.candidate.commons_page_id - b.candidate.commons_page_id;
  });
  return ranked;
}
