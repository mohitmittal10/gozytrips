/**
 * @fileOverview Confidence evaluation, ambiguity detection, and final selection
 * contract builder (Sections 8 & 13).
 */

import { DEFAULT_ENGINE_CONFIG, type WikimediaEngineConfig } from './config';
import { normalizeCommonsTitle } from './text-utils';
import type {
  AlternativeImagePayload,
  DiscoveryStage,
  EngineSelectionResponse,
  EngineStatus,
  EngineStopInput,
  RankedImageCandidate,
  RejectedCandidateRecord,
} from './types';

function toAlternativePayload(r: RankedImageCandidate): AlternativeImagePayload {
  return {
    commons_title: r.file_title,
    image_url: r.candidate.original_url,
    thumbnail_url: r.candidate.thumbnail_url || r.candidate.original_url,
    commons_page_url: r.candidate.commons_page_url,
    width: r.candidate.width,
    height: r.candidate.height,
    score: r.total_score,
    confidence: r.confidence,
    scores: r.scores,
    reasons: r.reasons,
    attribution: r.attribution,
  };
}

/**
 * Checks whether the top two candidates look like distinct subjects within a tight
 * score margin (< ambiguityMarginPoints), flagging potential ambiguity.
 */
function areTopCandidatesAmbiguous(
  first: RankedImageCandidate,
  second: RankedImageCandidate | undefined,
  config: WikimediaEngineConfig
): boolean {
  if (!second) return false;
  const margin = first.total_score - second.total_score;
  if (margin >= config.ambiguityMarginPoints) return false;

  // Two verified photos of the exact same confirmed attraction (strong entity match on both,
  // zero contradictions, and either High confidence or an exact attraction Commons category)
  // are valid alternatives of the SAME subject — NOT ambiguous subjects!
  const confirmedSameAttraction =
    first.entity_match_strength === 'strong' &&
    second.entity_match_strength === 'strong' &&
    first.contradictory_signals.length === 0 &&
    second.contradictory_signals.length === 0 &&
    ((first.confidence === 'high' && second.confidence === 'high') ||
      (first.corroborating_signals.includes('exact_category') &&
        second.corroborating_signals.includes('exact_category')));
  if (confirmedSameAttraction) return false;

  const titleA = normalizeCommonsTitle(first.file_title);
  const titleB = normalizeCommonsTitle(second.file_title);
  if (titleA !== titleB) {
    return true;
  }
  return false;
}

export interface SelectionTelemetry {
  api_requests: number;
  raw_candidates: number;
  unique_candidates: number;
  shortlisted_for_metadata: number;
  eligible_after_filter: number;
  rejected: RejectedCandidateRecord[];
  stages_executed: DiscoveryStage[];
  duration_ms: number;
}

/**
 * Selects the final verified image (or returns NO_VERIFIED_IMAGE / AMBIGUOUS / NEEDS_REVIEW)
 * based on deterministic confidence rules and ambiguity detection.
 */
export function selectFinalImage(
  stop: EngineStopInput,
  ranked: RankedImageCandidate[],
  telemetry: SelectionTelemetry,
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): EngineSelectionResponse {
  const nowIso = new Date().toISOString();
  const baseTelemetry = {
    api_requests: telemetry.api_requests,
    raw_candidates: telemetry.raw_candidates,
    unique_candidates: telemetry.unique_candidates,
    shortlisted_for_metadata: telemetry.shortlisted_for_metadata,
    eligible_after_filter: telemetry.eligible_after_filter,
    rejected_count: telemetry.rejected.length,
    stages_executed: telemetry.stages_executed,
    duration_ms: telemetry.duration_ms,
  };

  if (ranked.length === 0) {
    return {
      stop_id: stop.stop_id,
      status: 'no_verified_image',
      selected_image: null,
      alternatives: [],
      attribution: null,
      score_breakdown: null,
      reasons: [],
      warnings: ['No eligible Commons photographs passed hard filtering checks'],
      ranking_version: config.rankingAlgorithmVersion,
      last_verified_at: nowIso,
      cache_hit: false,
      telemetry: baseTelemetry,
    };
  }

  const top = ranked[0];
  const second = ranked[1];
  const alternatives = ranked.slice(1, 1 + config.maxAlternatives).map(toAlternativePayload);

  // Low-confidence candidates: auto-select as 'best_effort' rather than rejecting, so every day
  // gets a photo. We only emit 'no_verified_image' when truly zero candidates exist.
  if (top.confidence === 'low') {
    return {
      stop_id: stop.stop_id,
      status: 'selected',
      selected_image: {
        commons_title: top.file_title,
        image_url: top.candidate.original_url,
        thumbnail_url: top.candidate.thumbnail_url || top.candidate.original_url,
        commons_page_url: top.candidate.commons_page_url,
        width: top.candidate.width,
        height: top.candidate.height,
        score: top.total_score,
        confidence: top.confidence,
      },
      alternatives,
      attribution: {
        creator: top.attribution.creator,
        licence: top.attribution.licence_name,
        licence_url: top.attribution.licence_url,
        credit_text: top.attribution.credit_text,
      },
      score_breakdown: top.scores,
      reasons: top.reasons,
      warnings: [
        ...top.warnings,
        `Best-effort selection: top candidate "${top.file_title}" scored ${top.total_score} (low confidence < ${config.mediumConfidenceMinScore}); verify before use`,
      ],
      ranking_version: config.rankingAlgorithmVersion,
      last_verified_at: nowIso,
      cache_hit: false,
      telemetry: baseTelemetry,
    };
  }

  // Ambiguity check between #1 and #2
  const ambiguous = areTopCandidatesAmbiguous(top, second, config);
  if (ambiguous) {
    return {
      stop_id: stop.stop_id,
      status: 'ambiguous',
      selected_image: null,
      alternatives: ranked.slice(0, 1 + config.maxAlternatives).map(toAlternativePayload),
      attribution: null,
      score_breakdown: top.scores,
      reasons: top.reasons,
      warnings: [
        ...top.warnings,
        `Ambiguous ranking: top two candidates are within ${config.ambiguityMarginPoints} points (${top.total_score} vs ${second.total_score})`,
      ],
      ranking_version: config.rankingAlgorithmVersion,
      last_verified_at: nowIso,
      cache_hit: false,
      telemetry: baseTelemetry,
    };
  }

  // Check if auto-select threshold requires High while top is Medium
  let status: EngineStatus = 'selected';
  if (config.autoSelectMinConfidence === 'high' && top.confidence !== 'high') {
    status = 'needs_review';
  }

  return {
    stop_id: stop.stop_id,
    status,
    selected_image: {
      commons_title: top.file_title,
      image_url: top.candidate.original_url,
      thumbnail_url: top.candidate.thumbnail_url || top.candidate.original_url,
      commons_page_url: top.candidate.commons_page_url,
      width: top.candidate.width,
      height: top.candidate.height,
      score: top.total_score,
      confidence: top.confidence,
    },
    alternatives,
    attribution: {
      creator: top.attribution.creator,
      licence: top.attribution.licence_name,
      licence_url: top.attribution.licence_url,
      credit_text: top.attribution.credit_text,
    },
    score_breakdown: top.scores,
    reasons: top.reasons,
    warnings: top.warnings,
    ranking_version: config.rankingAlgorithmVersion,
    last_verified_at: nowIso,
    cache_hit: false,
    telemetry: baseTelemetry,
  };
}
