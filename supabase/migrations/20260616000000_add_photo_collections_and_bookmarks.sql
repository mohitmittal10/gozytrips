-- Migration: Add user-created photo collections (Instagram-style saved categories)
-- and bookmark/collection columns on photo_archive.

CREATE TABLE IF NOT EXISTS public.photo_collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_user_collection_name UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_photo_collections_user_created
    ON public.photo_collections (user_id, created_at DESC);

ALTER TABLE public.photo_collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own photo collections" ON public.photo_collections;
CREATE POLICY "Users can view their own photo collections"
    ON public.photo_collections FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own photo collections" ON public.photo_collections;
CREATE POLICY "Users can insert their own photo collections"
    ON public.photo_collections FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own photo collections" ON public.photo_collections;
CREATE POLICY "Users can update their own photo collections"
    ON public.photo_collections FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own photo collections" ON public.photo_collections;
CREATE POLICY "Users can delete their own photo collections"
    ON public.photo_collections FOR DELETE
    USING (auth.uid() = user_id);

GRANT ALL ON TABLE public.photo_collections TO authenticated;
GRANT ALL ON TABLE public.photo_collections TO service_role;

-- Extend photo_archive with bookmarking and optional collection assignment
ALTER TABLE public.photo_archive
    ADD COLUMN IF NOT EXISTS is_bookmarked BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS collection_id UUID REFERENCES public.photo_collections(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_photo_archive_user_bookmarked
    ON public.photo_archive (user_id, is_bookmarked)
    WHERE is_bookmarked = true;

CREATE INDEX IF NOT EXISTS idx_photo_archive_user_collection
    ON public.photo_archive (user_id, collection_id);

-- Backfill any pre-migration bookmarks stored inside metadata JSONB
UPDATE public.photo_archive
SET is_bookmarked = true
WHERE is_bookmarked = false
  AND lower(COALESCE(metadata->>'is_bookmarked', 'false')) = 'true';

NOTIFY pgrst, 'reload schema';
