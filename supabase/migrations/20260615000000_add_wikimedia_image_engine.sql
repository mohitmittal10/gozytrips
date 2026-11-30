-- Migration: Enterprise Wikimedia Image Retrieval, Filtering, Ranking & Selection Engine
-- Implements destination/attraction-level caching, file/revision metadata caching,
-- deterministic ranking audit logs, selected image bindings, and background worker jobs.

-- 1. ImageSearch: tracks destination/stop-level searches and cache freshness
CREATE TABLE IF NOT EXISTS public.wikimedia_image_searches (
    search_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stop_id TEXT NOT NULL,
    canonical_entity TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    query_version TEXT NOT NULL DEFAULT '1.0',
    ranking_algorithm_version TEXT NOT NULL DEFAULT '1.0',
    search_timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    search_status TEXT NOT NULL DEFAULT 'completed' CHECK (
        search_status IN ('selected', 'needs_review', 'ambiguous', 'no_verified_image', 'processing', 'failed')
    ),
    result_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wikimedia_searches_entity_loc
    ON public.wikimedia_image_searches (canonical_entity, location, query_version, ranking_algorithm_version);

CREATE INDEX IF NOT EXISTS idx_wikimedia_searches_stop
    ON public.wikimedia_image_searches (stop_id, search_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_wikimedia_searches_expires
    ON public.wikimedia_image_searches (expires_at);

-- 2. ImageCandidate: caches Commons file metadata keyed by page ID + revision
CREATE TABLE IF NOT EXISTS public.wikimedia_image_candidates (
    candidate_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commons_page_id BIGINT NOT NULL UNIQUE,
    commons_file_title TEXT NOT NULL,
    source_url TEXT NOT NULL,
    thumbnail_url TEXT,
    commons_page_url TEXT NOT NULL,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL DEFAULT '',
    file_size BIGINT,
    sha1 TEXT,
    perceptual_hash TEXT,
    revision_timestamp TEXT,
    description TEXT,
    object_name TEXT,
    categories TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    distance_metres DOUBLE PRECISION,
    licence_name TEXT,
    licence_url TEXT,
    licence_family TEXT,
    creator TEXT,
    attribution_text TEXT,
    quality_metrics JSONB,
    duplicate_group_id TEXT,
    url_verified BOOLEAN NOT NULL DEFAULT true,
    last_checked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wikimedia_candidates_title
    ON public.wikimedia_image_candidates (commons_file_title);

CREATE INDEX IF NOT EXISTS idx_wikimedia_candidates_phash
    ON public.wikimedia_image_candidates (perceptual_hash)
    WHERE perceptual_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wikimedia_candidates_sha1
    ON public.wikimedia_image_candidates (sha1)
    WHERE sha1 IS NOT NULL;

-- 3. ImageRanking: stores explainable score breakdowns per search & candidate
CREATE TABLE IF NOT EXISTS public.wikimedia_image_rankings (
    ranking_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    search_id UUID NOT NULL REFERENCES public.wikimedia_image_searches(search_id) ON DELETE CASCADE,
    candidate_id UUID NOT NULL REFERENCES public.wikimedia_image_candidates(candidate_id) ON DELETE CASCADE,
    ranking_algorithm_version TEXT NOT NULL DEFAULT '1.0',
    entity_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    geographic_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    context_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    category_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    technical_quality_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    metadata_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    aspect_ratio_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    total_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    confidence_level TEXT NOT NULL CHECK (confidence_level IN ('high', 'medium', 'low')),
    ranking_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    warnings TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ranking_timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_search_candidate_version UNIQUE (search_id, candidate_id, ranking_algorithm_version)
);

CREATE INDEX IF NOT EXISTS idx_wikimedia_rankings_search_score
    ON public.wikimedia_image_rankings (search_id, total_score DESC);

-- 4. SelectedDestinationImage: canonical destination/stop -> verified selected image cache
CREATE TABLE IF NOT EXISTS public.selected_destination_images (
    destination_or_stop_id TEXT PRIMARY KEY,
    canonical_entity TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    candidate_id UUID REFERENCES public.wikimedia_image_candidates(candidate_id) ON DELETE SET NULL,
    search_id UUID REFERENCES public.wikimedia_image_searches(search_id) ON DELETE SET NULL,
    selection_status TEXT NOT NULL CHECK (
        selection_status IN ('selected', 'needs_review', 'ambiguous', 'no_verified_image', 'processing')
    ),
    ranking_version TEXT NOT NULL DEFAULT '1.0',
    response_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_selected_dest_entity_loc
    ON public.selected_destination_images (canonical_entity, location, ranking_version);

CREATE INDEX IF NOT EXISTS idx_selected_dest_expires
    ON public.selected_destination_images (expires_at);

-- 5. Background Worker Queue for non-urgent / batch image resolution & re-verification
CREATE TABLE IF NOT EXISTS public.wikimedia_image_jobs (
    job_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    stop_id TEXT NOT NULL,
    request_payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    last_error TEXT,
    result_payload JSONB,
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    locked_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wikimedia_jobs_pending
    ON public.wikimedia_image_jobs (status, scheduled_for ASC)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_wikimedia_jobs_stop
    ON public.wikimedia_image_jobs (stop_id, created_at DESC);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.update_wikimedia_engine_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wikimedia_candidates_updated_at ON public.wikimedia_image_candidates;
CREATE TRIGGER trg_wikimedia_candidates_updated_at
    BEFORE UPDATE ON public.wikimedia_image_candidates
    FOR EACH ROW EXECUTE FUNCTION public.update_wikimedia_engine_updated_at();

DROP TRIGGER IF EXISTS trg_selected_dest_images_updated_at ON public.selected_destination_images;
CREATE TRIGGER trg_selected_dest_images_updated_at
    BEFORE UPDATE ON public.selected_destination_images
    FOR EACH ROW EXECUTE FUNCTION public.update_wikimedia_engine_updated_at();

DROP TRIGGER IF EXISTS trg_wikimedia_jobs_updated_at ON public.wikimedia_image_jobs;
CREATE TRIGGER trg_wikimedia_jobs_updated_at
    BEFORE UPDATE ON public.wikimedia_image_jobs
    FOR EACH ROW EXECUTE FUNCTION public.update_wikimedia_engine_updated_at();

-- Enable RLS
ALTER TABLE public.wikimedia_image_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wikimedia_image_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wikimedia_image_rankings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.selected_destination_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wikimedia_image_jobs ENABLE ROW LEVEL SECURITY;

-- Policies: Authenticated users can read cached destination selections/candidates;
-- service_role handles writes and background jobs.
DROP POLICY IF EXISTS "Authenticated read wikimedia searches" ON public.wikimedia_image_searches;
CREATE POLICY "Authenticated read wikimedia searches"
    ON public.wikimedia_image_searches FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated read wikimedia candidates" ON public.wikimedia_image_candidates;
CREATE POLICY "Authenticated read wikimedia candidates"
    ON public.wikimedia_image_candidates FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated read wikimedia rankings" ON public.wikimedia_image_rankings;
CREATE POLICY "Authenticated read wikimedia rankings"
    ON public.wikimedia_image_rankings FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated read selected destination images" ON public.selected_destination_images;
CREATE POLICY "Authenticated read selected destination images"
    ON public.selected_destination_images FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users read own wikimedia jobs" ON public.wikimedia_image_jobs;
CREATE POLICY "Users read own wikimedia jobs"
    ON public.wikimedia_image_jobs FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.wikimedia_image_searches TO authenticated;
GRANT SELECT ON TABLE public.wikimedia_image_candidates TO authenticated;
GRANT SELECT ON TABLE public.wikimedia_image_rankings TO authenticated;
GRANT SELECT ON TABLE public.selected_destination_images TO authenticated;
GRANT SELECT ON TABLE public.wikimedia_image_jobs TO authenticated;

GRANT ALL ON TABLE public.wikimedia_image_searches TO service_role;
GRANT ALL ON TABLE public.wikimedia_image_candidates TO service_role;
GRANT ALL ON TABLE public.wikimedia_image_rankings TO service_role;
GRANT ALL ON TABLE public.selected_destination_images TO service_role;
GRANT ALL ON TABLE public.wikimedia_image_jobs TO service_role;
