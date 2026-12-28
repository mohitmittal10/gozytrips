-- P1 Database Optimization, Schema Reconciliation, RLS Performance & Atomic RPCs
-- Defensive to_regclass(...) guards ensure this migration succeeds even if
-- optional feature migrations (e.g. wikimedia engine, photo archive) are not yet applied.

-- ============================================================================
-- 1. Reconcile missing DDL (client_messages, webhook events, missing columns)
-- ============================================================================
DO $$
BEGIN
  IF to_regclass('public.client_enquiry_responses') IS NOT NULL
     AND to_regclass('public.client_enquiry_forms') IS NOT NULL THEN
    CREATE TABLE IF NOT EXISTS public.client_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      response_id UUID NOT NULL REFERENCES public.client_enquiry_responses(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('agent', 'client')),
      sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
    );

    ALTER TABLE public.client_messages
      ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

    CREATE INDEX IF NOT EXISTS idx_client_messages_response_created
      ON public.client_messages (response_id, created_at ASC);

    CREATE INDEX IF NOT EXISTS idx_client_messages_unread
      ON public.client_messages (response_id, sender_role, is_read)
      WHERE is_read = false;

    ALTER TABLE public.client_messages ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "client_messages_select_participants" ON public.client_messages;
    CREATE POLICY "client_messages_select_participants"
      ON public.client_messages
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.client_enquiry_responses r
          JOIN public.client_enquiry_forms f ON f.id = r.form_id
          WHERE r.id = response_id
            AND (
              r.client_user_id = (select auth.uid())
              OR f.user_id = (select auth.uid())
            )
        )
      );

    DROP POLICY IF EXISTS "client_messages_insert_participants" ON public.client_messages;
    CREATE POLICY "client_messages_insert_participants"
      ON public.client_messages
      FOR INSERT
      TO authenticated
      WITH CHECK (
        sender_id = (select auth.uid())
        AND EXISTS (
          SELECT 1
          FROM public.client_enquiry_responses r
          JOIN public.client_enquiry_forms f ON f.id = r.form_id
          WHERE r.id = response_id
            AND (
              (sender_role = 'client' AND r.client_user_id = (select auth.uid()))
              OR (sender_role = 'agent' AND f.user_id = (select auth.uid()))
            )
        )
      );

    GRANT SELECT, INSERT ON public.client_messages TO authenticated;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.agency_settings') IS NOT NULL THEN
    ALTER TABLE public.agency_settings
      ADD COLUMN IF NOT EXISTS brand_name TEXT,
      ADD COLUMN IF NOT EXISTS logo_url TEXT;
  END IF;

  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    ALTER TABLE public.user_profiles
      ADD COLUMN IF NOT EXISTS logo_url TEXT;
  END IF;

  IF to_regclass('public.client_enquiry_responses') IS NOT NULL THEN
    ALTER TABLE public.client_enquiry_responses
      ADD COLUMN IF NOT EXISTS agent_note TEXT,
      ADD COLUMN IF NOT EXISTS agent_note_updated_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS itinerary_share_url TEXT;
  END IF;

  IF to_regclass('public.subscriptions') IS NOT NULL THEN
    ALTER TABLE public.subscriptions
      ADD COLUMN IF NOT EXISTS last_event_created_at BIGINT;
  END IF;
END $$;

-- Webhook event deduplication & ordering support
CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  subscription_id TEXT,
  payload_created_at BIGINT,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. Missing FK & Query-Path Indexes (guarded by table existence)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF to_regclass('public.standalone_bookings') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_standalone_bookings_user_created
      ON public.standalone_bookings (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_standalone_bookings_client_id
      ON public.standalone_bookings (client_id)
      WHERE client_id IS NOT NULL;
  END IF;

  IF to_regclass('public.itinerary_status_events') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_itinerary_status_events_user_id
      ON public.itinerary_status_events (user_id);
    CREATE INDEX IF NOT EXISTS idx_itinerary_status_events_itinerary_id
      ON public.itinerary_status_events (itinerary_id, changed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_itinerary_status_events_changed_by
      ON public.itinerary_status_events (changed_by);
  END IF;

  IF to_regclass('public.itineraries') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_itineraries_user_updated
      ON public.itineraries (user_id, updated_at DESC);
  END IF;

  IF to_regclass('public.clients') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_clients_user_lower_email
      ON public.clients (user_id, lower(email));
    CREATE INDEX IF NOT EXISTS idx_clients_tags_gin
      ON public.clients USING GIN (tags);
  END IF;

  IF to_regclass('public.client_enquiry_responses') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_cer_converted_itinerary_id
      ON public.client_enquiry_responses (converted_itinerary_id)
      WHERE converted_itinerary_id IS NOT NULL;
  END IF;

  IF to_regclass('public.reference_options') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_reference_options_scope_active
      ON public.reference_options (scope, is_active, sort_order);
    CREATE INDEX IF NOT EXISTS idx_reference_options_user_id
      ON public.reference_options (user_id)
      WHERE user_id IS NOT NULL;
  END IF;

  IF to_regclass('public.wikimedia_image_rankings') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_wikimedia_rankings_candidate_id
      ON public.wikimedia_image_rankings (candidate_id);
  END IF;

  IF to_regclass('public.selected_destination_images') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_selected_dest_images_candidate_id
      ON public.selected_destination_images (candidate_id)
      WHERE candidate_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_selected_dest_images_search_id
      ON public.selected_destination_images (search_id)
      WHERE search_id IS NOT NULL;
  END IF;

  IF to_regclass('public.wikimedia_image_jobs') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_wikimedia_jobs_user_id
      ON public.wikimedia_image_jobs (user_id)
      WHERE user_id IS NOT NULL;
  END IF;

  IF to_regclass('public.photo_archive') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_photo_archive_title_trgm
      ON public.photo_archive USING GIN (title gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_photo_archive_search_term_trgm
      ON public.photo_archive USING GIN (search_term gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_photo_archive_destination_trgm
      ON public.photo_archive USING GIN (destination gin_trgm_ops);
  END IF;
END $$;

-- ============================================================================
-- 3. RLS InitPlan Optimization: wrap auth.uid() in (select auth.uid())
-- ============================================================================
DO $$
BEGIN
  IF to_regclass('public.clients') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own clients" ON public.clients;
    CREATE POLICY "Users can view their own clients"
      ON public.clients FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own clients" ON public.clients;
    CREATE POLICY "Users can insert their own clients"
      ON public.clients FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own clients" ON public.clients;
    CREATE POLICY "Users can update their own clients"
      ON public.clients FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own clients" ON public.clients;
    CREATE POLICY "Users can delete their own clients"
      ON public.clients FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own audit logs" ON public.audit_logs;
    CREATE POLICY "Users can view their own audit logs"
      ON public.audit_logs FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own audit logs" ON public.audit_logs;
    CREATE POLICY "Users can insert their own audit logs"
      ON public.audit_logs FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.trip_line_items') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can manage line items for their itineraries" ON public.trip_line_items;
    DROP POLICY IF EXISTS "Users can manage their own trip line items" ON public.trip_line_items;
    CREATE POLICY "Users can manage line items for their itineraries"
      ON public.trip_line_items FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_line_items.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_line_items.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      );
  END IF;

  IF to_regclass('public.agency_settings') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own agency settings" ON public.agency_settings;
    DROP POLICY IF EXISTS "Users can view own agency settings" ON public.agency_settings;
    CREATE POLICY "Users can view their own agency settings"
      ON public.agency_settings FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own agency settings" ON public.agency_settings;
    DROP POLICY IF EXISTS "Users can insert own agency settings" ON public.agency_settings;
    CREATE POLICY "Users can insert their own agency settings"
      ON public.agency_settings FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own agency settings" ON public.agency_settings;
    DROP POLICY IF EXISTS "Users can update own agency settings" ON public.agency_settings;
    CREATE POLICY "Users can update their own agency settings"
      ON public.agency_settings FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.standalone_bookings') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own standalone bookings" ON public.standalone_bookings;
    CREATE POLICY "Users can view their own standalone bookings"
      ON public.standalone_bookings FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can create their own standalone bookings" ON public.standalone_bookings;
    DROP POLICY IF EXISTS "Users can insert their own standalone bookings" ON public.standalone_bookings;
    CREATE POLICY "Users can create their own standalone bookings"
      ON public.standalone_bookings FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own standalone bookings" ON public.standalone_bookings;
    CREATE POLICY "Users can update their own standalone bookings"
      ON public.standalone_bookings FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own standalone bookings" ON public.standalone_bookings;
    CREATE POLICY "Users can delete their own standalone bookings"
      ON public.standalone_bookings FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.trip_payments') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can manage payments for their itineraries" ON public.trip_payments;
    DROP POLICY IF EXISTS "Users can manage their own trip payments" ON public.trip_payments;
    CREATE POLICY "Users can manage payments for their itineraries"
      ON public.trip_payments FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_payments.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_payments.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      );
  END IF;

  IF to_regclass('public.trip_expenses') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can manage expenses for their itineraries" ON public.trip_expenses;
    DROP POLICY IF EXISTS "Users can manage their own trip expenses" ON public.trip_expenses;
    CREATE POLICY "Users can manage expenses for their itineraries"
      ON public.trip_expenses FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_expenses.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.itineraries
          WHERE itineraries.id = trip_expenses.itinerary_id
            AND itineraries.user_id = (select auth.uid())
        )
      );
  END IF;

  IF to_regclass('public.itinerary_status_events') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can read their own status events" ON public.itinerary_status_events;
    DROP POLICY IF EXISTS "Users can view their own status events" ON public.itinerary_status_events;
    CREATE POLICY "Users can read their own status events"
      ON public.itinerary_status_events FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own status events" ON public.itinerary_status_events;
    CREATE POLICY "Users can insert their own status events"
      ON public.itinerary_status_events FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own status events" ON public.itinerary_status_events;
    CREATE POLICY "Users can update their own status events"
      ON public.itinerary_status_events FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own status events" ON public.itinerary_status_events;
    CREATE POLICY "Users can delete their own status events"
      ON public.itinerary_status_events FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.reference_options') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view global and their own reference options" ON public.reference_options;
    CREATE POLICY "Users can view global and their own reference options"
      ON public.reference_options FOR SELECT TO authenticated
      USING (user_id IS NULL OR user_id = (select auth.uid()));

    DROP POLICY IF EXISTS "Users can manage their own reference options" ON public.reference_options;
    DROP POLICY IF EXISTS "Users can insert their own reference options" ON public.reference_options;
    CREATE POLICY "Users can insert their own reference options"
      ON public.reference_options FOR INSERT TO authenticated
      WITH CHECK (user_id = (select auth.uid()));

    DROP POLICY IF EXISTS "Users can update their own reference options" ON public.reference_options;
    CREATE POLICY "Users can update their own reference options"
      ON public.reference_options FOR UPDATE TO authenticated
      USING (user_id = (select auth.uid()))
      WITH CHECK (user_id = (select auth.uid()));

    DROP POLICY IF EXISTS "Users can delete their own reference options" ON public.reference_options;
    CREATE POLICY "Users can delete their own reference options"
      ON public.reference_options FOR DELETE TO authenticated
      USING (user_id = (select auth.uid()));
  END IF;

  IF to_regclass('public.vendor_enquiries') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own vendor enquiries" ON public.vendor_enquiries;
    CREATE POLICY "Users can view their own vendor enquiries"
      ON public.vendor_enquiries FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own vendor enquiries" ON public.vendor_enquiries;
    CREATE POLICY "Users can insert their own vendor enquiries"
      ON public.vendor_enquiries FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own vendor enquiries" ON public.vendor_enquiries;
    CREATE POLICY "Users can update their own vendor enquiries"
      ON public.vendor_enquiries FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own vendor enquiries" ON public.vendor_enquiries;
    CREATE POLICY "Users can delete their own vendor enquiries"
      ON public.vendor_enquiries FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.user_preferences') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own preferences" ON public.user_preferences;
    CREATE POLICY "Users can view their own preferences"
      ON public.user_preferences FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own preferences" ON public.user_preferences;
    CREATE POLICY "Users can insert their own preferences"
      ON public.user_preferences FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own preferences" ON public.user_preferences;
    CREATE POLICY "Users can update their own preferences"
      ON public.user_preferences FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.user_form_drafts') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can manage their own drafts" ON public.user_form_drafts;
    DROP POLICY IF EXISTS "Users can manage their own form drafts" ON public.user_form_drafts;
    CREATE POLICY "Users can manage their own drafts"
      ON public.user_form_drafts FOR ALL TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.subscriptions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own subscriptions" ON public.subscriptions;
    CREATE POLICY "Users can view their own subscriptions"
      ON public.subscriptions FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.rate_limits') IS NOT NULL THEN
    DROP POLICY IF EXISTS "rate_limits_service_role" ON public.rate_limits;
    DROP POLICY IF EXISTS "rate_limits_own_rows" ON public.rate_limits;
    CREATE POLICY "rate_limits_own_rows"
      ON public.rate_limits FOR ALL TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.photo_archive') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own and global photos" ON public.photo_archive;
    CREATE POLICY "Users can view their own and global photos"
      ON public.photo_archive FOR SELECT
      USING ((select auth.uid()) = user_id OR user_id IS NULL);

    DROP POLICY IF EXISTS "Users can insert their own photos" ON public.photo_archive;
    CREATE POLICY "Users can insert their own photos"
      ON public.photo_archive FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own photos" ON public.photo_archive;
    CREATE POLICY "Users can update their own photos"
      ON public.photo_archive FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own photos" ON public.photo_archive;
    CREATE POLICY "Users can delete their own photos"
      ON public.photo_archive FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.wikimedia_image_jobs') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users read own wikimedia jobs" ON public.wikimedia_image_jobs;
    CREATE POLICY "Users read own wikimedia jobs"
      ON public.wikimedia_image_jobs FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;

  IF to_regclass('public.photo_collections') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can view their own photo collections" ON public.photo_collections;
    DROP POLICY IF EXISTS "Users can view their own collections" ON public.photo_collections;
    CREATE POLICY "Users can view their own photo collections"
      ON public.photo_collections FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can insert their own photo collections" ON public.photo_collections;
    DROP POLICY IF EXISTS "Users can insert their own collections" ON public.photo_collections;
    CREATE POLICY "Users can insert their own photo collections"
      ON public.photo_collections FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can update their own photo collections" ON public.photo_collections;
    DROP POLICY IF EXISTS "Users can update their own collections" ON public.photo_collections;
    CREATE POLICY "Users can update their own photo collections"
      ON public.photo_collections FOR UPDATE TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);

    DROP POLICY IF EXISTS "Users can delete their own photo collections" ON public.photo_collections;
    DROP POLICY IF EXISTS "Users can delete their own collections" ON public.photo_collections;
    CREATE POLICY "Users can delete their own photo collections"
      ON public.photo_collections FOR DELETE TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;
END $$;

-- ============================================================================
-- 4. Pin search_path on remaining trigger/helper functions (if present)
-- ============================================================================
DO $$
DECLARE
  fn_sig TEXT;
  fn_sigs TEXT[] := ARRAY[
    'public.handle_new_user()',
    'public.handle_updated_at()',
    'public.update_agency_settings_updated_at()',
    'public.update_standalone_bookings_updated_at()',
    'public.update_last_activity_at()',
    'public.generate_trip_id()',
    'public.set_trip_id()',
    'public.update_user_preferences_updated_at()',
    'public.update_user_form_drafts_updated_at()',
    'public.update_subscriptions_updated_at()',
    'public.sync_subscription_to_profile()',
    'public.update_client_enquiry_forms_updated_at()',
    'public.update_wikimedia_engine_updated_at()'
  ];
BEGIN
  FOREACH fn_sig IN ARRAY fn_sigs LOOP
    IF to_regprocedure(fn_sig) IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn_sig);
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 5. Atomic Multi-Step RPCs
-- ============================================================================

-- Replace trip_line_items atomically inside a single Postgres transaction
CREATE OR REPLACE FUNCTION public.replace_trip_line_items(
  target_itinerary_id UUID,
  items JSONB DEFAULT '[]'::jsonb
)
RETURNS VOID AS $$
DECLARE
  owner_id UUID;
BEGIN
  SELECT user_id INTO owner_id
  FROM public.itineraries
  WHERE id = target_itinerary_id;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'Itinerary not found' USING ERRCODE = 'P0002';
  END IF;

  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND owner_id IS DISTINCT FROM (select auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.trip_line_items
  WHERE itinerary_id = target_itinerary_id;

  IF jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0 THEN
    INSERT INTO public.trip_line_items (
      itinerary_id,
      title,
      category,
      net_cost,
      markup_percentage
    )
    SELECT
      target_itinerary_id,
      COALESCE(NULLIF(elem->>'title', ''), 'Item'),
      COALESCE(NULLIF(elem->>'category', ''), 'Activity'),
      COALESCE((elem->>'net_cost')::numeric, 0),
      COALESCE((elem->>'markup_percentage')::numeric, 0)
    FROM jsonb_array_elements(items) AS elem;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.replace_trip_line_items(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.replace_trip_line_items(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.replace_trip_line_items(UUID, JSONB) TO service_role;

-- Update itinerary status, mirror to linked enquiry response, and record history atomically
CREATE OR REPLACE FUNCTION public.update_itinerary_status_atomic(
  target_trip_id UUID,
  target_user_id UUID,
  next_status TEXT,
  next_workflow_status TEXT DEFAULT NULL,
  old_status_fallback TEXT DEFAULT 'unknown',
  event_notes TEXT DEFAULT 'Status updated via centralized action'
)
RETURNS VOID AS $$
DECLARE
  current_status TEXT;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND target_user_id IS DISTINCT FROM (select auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(LOWER(status), ''), old_status_fallback)
  INTO current_status
  FROM public.itineraries
  WHERE id = target_trip_id AND user_id = target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Itinerary not found' USING ERRCODE = 'P0002';
  END IF;

  IF current_status IS DISTINCT FROM next_status THEN
    UPDATE public.itineraries
    SET status = next_status,
        last_activity_at = timezone('utc'::text, now())
    WHERE id = target_trip_id AND user_id = target_user_id;

    INSERT INTO public.itinerary_status_events (
      user_id,
      itinerary_id,
      from_status,
      to_status,
      changed_by,
      notes
    )
    VALUES (
      target_user_id,
      target_trip_id,
      current_status,
      next_status,
      target_user_id,
      event_notes
    );
  END IF;

  IF next_workflow_status IS NOT NULL THEN
    UPDATE public.client_enquiry_responses
    SET workflow_status = next_workflow_status
    WHERE converted_itinerary_id = target_trip_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.update_itinerary_status_atomic(UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_itinerary_status_atomic(UUID, UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_itinerary_status_atomic(UUID, UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Bulk-clear photo_archive references & delete photo_collection atomically
CREATE OR REPLACE FUNCTION public.delete_photo_collection_atomic(
  target_collection_id UUID,
  target_user_id UUID
)
RETURNS VOID AS $$
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND target_user_id IS DISTINCT FROM (select auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.photo_archive
  SET collection_id = NULL,
      metadata = COALESCE(metadata, '{}'::jsonb) || '{"collection_id": null, "collection_name": null}'::jsonb,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = target_user_id
    AND collection_id = target_collection_id;

  DELETE FROM public.photo_collections
  WHERE id = target_collection_id
    AND user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.delete_photo_collection_atomic(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_photo_collection_atomic(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_photo_collection_atomic(UUID, UUID) TO service_role;
