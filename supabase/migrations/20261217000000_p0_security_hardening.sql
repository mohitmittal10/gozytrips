-- P0 Security Hardening Migration
-- 1. Lock down get_user_bootstrap_data RPC against cross-tenant IDOR & remove google_refresh_token exposure
-- 2. Remove public/anon RLS enumeration & direct inserts on client_enquiry_forms / client_enquiry_responses
-- 3. Protect user_profiles.plan_type and user_profiles.account_role on BOTH INSERT and UPDATE
-- 4. Pin search_path on SECURITY DEFINER functions

-- ============================================================================
-- 1. user_profiles account_role + INSERT/UPDATE column protection
-- ============================================================================
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS account_role TEXT NOT NULL DEFAULT 'agent'
  CHECK (account_role IN ('agent', 'client'));

CREATE OR REPLACE FUNCTION public.protect_user_profile_plan_type()
RETURNS TRIGGER AS $$
BEGIN
  IF current_setting('role', true) IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.plan_type := 'starter';
      NEW.account_role := 'agent';
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.plan_type IS DISTINCT FROM OLD.plan_type THEN
        NEW.plan_type := OLD.plan_type;
      END IF;
      IF NEW.account_role IS DISTINCT FROM OLD.account_role THEN
        NEW.account_role := OLD.account_role;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_protect_profile_plan_type ON public.user_profiles;
CREATE TRIGGER trigger_protect_profile_plan_type
  BEFORE INSERT OR UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_profile_plan_type();

-- ============================================================================
-- 2. Fix IDOR + Secret Leakage in get_user_bootstrap_data
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_user_bootstrap_data(target_user_id UUID)
RETURNS JSON AS $$
DECLARE
  profile_data JSONB;
  settings_data JSONB;
  preferences_data JSONB;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND (auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM target_user_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  -- Never expose google_refresh_token to client bootstrap state
  SELECT
    (to_jsonb(p) - 'google_refresh_token') ||
    jsonb_build_object('has_google_backup', (p.google_refresh_token IS NOT NULL))
  INTO profile_data
  FROM public.user_profiles p
  WHERE p.id = target_user_id;

  SELECT to_jsonb(s)
  INTO settings_data
  FROM public.agency_settings s
  WHERE s.user_id = target_user_id;

  SELECT to_jsonb(pr)
  INTO preferences_data
  FROM public.user_preferences pr
  WHERE pr.user_id = target_user_id;

  IF preferences_data IS NULL THEN
    INSERT INTO public.user_preferences (user_id)
    VALUES (target_user_id)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT to_jsonb(pr)
    INTO preferences_data
    FROM public.user_preferences pr
    WHERE pr.user_id = target_user_id;
  END IF;

  RETURN json_build_object(
    'profile', profile_data,
    'settings', settings_data,
    'preferences', preferences_data
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.get_user_bootstrap_data(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_bootstrap_data(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_bootstrap_data(UUID) TO service_role;

-- ============================================================================
-- 3. Remove public/anon RLS enumeration & direct inserts on enquiry tables
-- ============================================================================
DROP POLICY IF EXISTS "cef_public_read_active" ON public.client_enquiry_forms;
DROP POLICY IF EXISTS "cef_service_role" ON public.client_enquiry_forms;
DROP POLICY IF EXISTS "cef_agent_all" ON public.client_enquiry_forms;

CREATE POLICY "cef_agent_all"
  ON public.client_enquiry_forms
  FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "cer_public_insert" ON public.client_enquiry_responses;
DROP POLICY IF EXISTS "cer_service_role" ON public.client_enquiry_responses;
DROP POLICY IF EXISTS "cer_agent_read_own_form_responses" ON public.client_enquiry_responses;
DROP POLICY IF EXISTS "cer_agent_update_own_form_responses" ON public.client_enquiry_responses;
DROP POLICY IF EXISTS "cer_client_read_own" ON public.client_enquiry_responses;

CREATE POLICY "cer_agent_read_own_form_responses"
  ON public.client_enquiry_responses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.client_enquiry_forms f
      WHERE f.id = form_id
        AND f.user_id = (select auth.uid())
    )
  );

CREATE POLICY "cer_agent_update_own_form_responses"
  ON public.client_enquiry_responses
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.client_enquiry_forms f
      WHERE f.id = form_id
        AND f.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.client_enquiry_forms f
      WHERE f.id = form_id
        AND f.user_id = (select auth.uid())
    )
  );

CREATE POLICY "cer_client_read_own"
  ON public.client_enquiry_responses
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = client_user_id);

REVOKE SELECT, INSERT ON public.client_enquiry_forms FROM anon;
REVOKE INSERT ON public.client_enquiry_responses FROM anon;

-- ============================================================================
-- 4. Pin search_path on existing SECURITY DEFINER audit trigger functions
-- ============================================================================
ALTER FUNCTION public.log_itinerary_delete() SET search_path = public;
ALTER FUNCTION public.log_client_delete() SET search_path = public;
ALTER FUNCTION public.log_status_change() SET search_path = public;
