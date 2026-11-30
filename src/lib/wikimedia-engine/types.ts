/**
 * @fileOverview Type definitions for the Wanderlabs Wikimedia Image Retrieval,
 * Filtering, Ranking and Selection Engine.
 */

export type StopCategory =
  | 'monument'
  | 'building'
  | 'viewpoint'
  | 'waterfall'
  | 'village'
  | 'beach'
  | 'mountain'
  | 'lake'
  | 'natural_attraction'
  | 'general_destination';

export type LicenceFamily =
  | 'CC0'
  | 'PUBLIC_DOMAIN'
  | 'CC_BY'
  | 'CC_BY_SA'
  | 'NON_COMMERCIAL'
  | 'NO_DERIVS'
  | 'RESTRICTED'
  | 'UNKNOWN';

export type DiscoveryStage =
  | 'stage1_text_queries'
  | 'stage2_geosearch'
  | 'stage3_aliases_local'
  | 'stage4_category_traversal'
  | 'stage5_expanded_geo'
  | 'stage6_broad_fallback';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type EngineStatus =
  | 'selected'
  | 'needs_review'
  | 'ambiguous'
  | 'no_verified_image'
  | 'processing';

export interface EngineStopInput {
  stop_id: string;
  attraction_name: string;
  destination_name?: string | null;
  stop_description?: string | null;
  stop_category?: string | null;
  locality?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  known_aliases?: string[] | null;
  local_name?: string | null;
  search_queries: string[];
  /** Override target display aspect ratio (default 16/9 = 1.7778). */
  target_aspect_ratio?: number;
  /** Preferred container orientation ('landscape' | 'portrait' | 'any'). */
  target_orientation?: 'landscape' | 'portrait' | 'any';
  /** Allow animated images (default false for static itinerary cards). */
  allow_animated?: boolean;
  /** Marks background worker execution so maxlag is applied to Wikimedia requests. */
  is_background_job?: boolean;
  /** Bypass cache lookup and force fresh retrieval. */
  force_refresh?: boolean;
}

export interface RawCommonsCandidate {
  commons_page_id: number;
  commons_file_title: string;
  original_url: string;
  thumbnail_url: string | null;
  analysis_thumbnail_url?: string | null;
  commons_page_url: string;
  width: number;
  height: number;
  mime_type: string;
  file_size: number | null;
  revision_timestamp: string | null;
  sha1: string | null;
  latitude: number | null;
  longitude: number | null;
  geosearch_dist_m?: number | null;
  matched_queries: string[];
  discovery_stages: DiscoveryStage[];
  extmetadata_loaded: boolean;
}

export interface LicenceClassification {
  family: LicenceFamily;
  raw_name: string | null;
  url: string | null;
  approved: boolean;
  commercial_allowed: boolean;
  requires_attribution: boolean;
  requires_share_alike: boolean;
  reason: string;
}

export interface ImageQualityMetrics {
  analyzed: boolean;
  resolution_score: number;       // 0..4
  sharpness_score: number;        // 0..3
  exposure_score: number;         // 0..2
  artifact_score: number;         // 0..1
  total_technical_score: number;  // 0..10
  laplacian_variance: number | null;
  mean_luminance: number | null;
  clipped_dark_ratio: number | null;
  clipped_bright_ratio: number | null;
  blockiness_ratio: number | null;
  is_animated: boolean;
  perceptual_hash: string | null;
  analysis_warnings: string[];
}

export interface AttributionInfo {
  creator: string;
  licence_name: string;
  licence_url: string;
  source_page_url: string;
  credit_text: string;
}

export interface EnrichedCommonsCandidate extends RawCommonsCandidate {
  description: string | null;
  object_name: string | null;
  original_file_name: string | null;
  categories: string[];
  creator: string | null;
  credit: string | null;
  licence: LicenceClassification;
  attribution: AttributionInfo;
  distance_metres: number | null;
  quality_metrics: ImageQualityMetrics | null;
  url_verified: boolean | null;
  duplicate_group_id: string | null;
}

export type RejectionReasonCode =
  | 'file_type'
  | 'animated'
  | 'title_excluded'
  | 'resolution'
  | 'licence_missing'
  | 'licence_unapproved'
  | 'unavailable'
  | 'duplicate';

export interface RejectedCandidateRecord {
  commons_page_id: number;
  commons_file_title: string;
  reason_code: RejectionReasonCode;
  reason_detail: string;
  duplicate_of_page_id?: number;
}

export interface ScoreBreakdown {
  entity_relevance: number;      // max 35
  geographic_relevance: number;  // max 25
  contextual_relevance: number;  // max 15
  category_relevance: number;    // max 10
  technical_quality: number;     // max 10
  metadata_completeness: number; // max 3
  display_suitability: number;   // max 2
}

export interface RankedImageCandidate {
  candidate: EnrichedCommonsCandidate;
  file_title: string;
  total_score: number;
  confidence: ConfidenceLevel;
  scores: ScoreBreakdown;
  entity_match_strength: 'strong' | 'moderate' | 'weak' | 'none';
  corroborating_signals: string[];
  contradictory_signals: string[];
  reasons: string[];
  warnings: string[];
  attribution: AttributionInfo;
}

export interface SelectedImagePayload {
  commons_title: string;
  image_url: string;
  thumbnail_url: string;
  commons_page_url: string;
  width: number;
  height: number;
  score: number;
  confidence: ConfidenceLevel;
}

export interface AlternativeImagePayload {
  commons_title: string;
  image_url: string;
  thumbnail_url: string;
  commons_page_url: string;
  width: number;
  height: number;
  score: number;
  confidence: ConfidenceLevel;
  scores: ScoreBreakdown;
  reasons: string[];
  attribution: AttributionInfo;
}

export interface EngineSelectionResponse {
  stop_id: string;
  status: EngineStatus;
  selected_image: SelectedImagePayload | null;
  alternatives: AlternativeImagePayload[];
  attribution: {
    creator: string;
    licence: string;
    licence_url: string;
    credit_text: string;
  } | null;
  score_breakdown: ScoreBreakdown | null;
  reasons: string[];
  warnings: string[];
  ranking_version: string;
  last_verified_at: string;
  cache_hit: boolean;
  telemetry?: {
    api_requests: number;
    raw_candidates: number;
    unique_candidates: number;
    shortlisted_for_metadata: number;
    eligible_after_filter: number;
    rejected_count: number;
    stages_executed: DiscoveryStage[];
    duration_ms: number;
  };
}
