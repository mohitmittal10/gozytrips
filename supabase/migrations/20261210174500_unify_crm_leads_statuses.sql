-- ──────────────────────────────────────────────────────────────────────────────
-- Migration: Unify CRM itinerary statuses with Leads workflow statuses & sync
-- Created: 2026-12-10
-- Purpose:
--   1. Align `reference_options(scope='itinerary_status')` labels with Leads:
--      New Enquiry, Under Review, Itinerary Ready, Booked, Rejected, Completed.
--   2. Allow `rejected` and `completed` in `client_enquiry_responses.workflow_status`
--      so CRM terminal transitions sync cleanly back to Leads & Client Portal.
--   3. Backfill any linked enquiry responses / itineraries whose client_id or
--      status drifted out of sync.
-- ──────────────────────────────────────────────────────────────────────────────

-- 1. Update reference_options display labels for itinerary_status
INSERT INTO public.reference_options (scope, value, label, sort_order, is_active, metadata)
VALUES
  ('itinerary_status', 'draft',     'New Enquiry',     10, true, '{"color": "sky", "borderColor": "border-sky-500/30", "bgColor": "bg-sky-500/10"}'::jsonb),
  ('itinerary_status', 'proposed',  'Under Review',    20, true, '{"color": "amber", "borderColor": "border-amber-500/30", "bgColor": "bg-amber-500/10"}'::jsonb),
  ('itinerary_status', 'sent',      'Itinerary Ready', 30, true, '{"color": "purple", "borderColor": "border-purple-500/30", "bgColor": "bg-purple-500/10"}'::jsonb),
  ('itinerary_status', 'booked',    'Booked',          40, true, '{"color": "green", "borderColor": "border-emerald-500/30", "bgColor": "bg-emerald-500/10"}'::jsonb),
  ('itinerary_status', 'rejected',  'Rejected',        50, true, '{"color": "red", "borderColor": "border-rose-500/30", "bgColor": "bg-rose-500/10"}'::jsonb),
  ('itinerary_status', 'completed', 'Completed',       60, true, '{"color": "teal", "borderColor": "border-teal-500/30", "bgColor": "bg-teal-500/10"}'::jsonb)
ON CONFLICT (scope, value) WHERE user_id IS NULL DO UPDATE
SET
  label = EXCLUDED.label,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  metadata = EXCLUDED.metadata,
  updated_at = NOW();

-- Fallback update for setups where reference_options has no unique index on (scope, value)
UPDATE public.reference_options SET label = 'New Enquiry'     WHERE scope = 'itinerary_status' AND value = 'draft';
UPDATE public.reference_options SET label = 'Under Review'    WHERE scope = 'itinerary_status' AND value = 'proposed';
UPDATE public.reference_options SET label = 'Itinerary Ready' WHERE scope = 'itinerary_status' AND value = 'sent';
UPDATE public.reference_options SET label = 'Booked'          WHERE scope = 'itinerary_status' AND value = 'booked';
UPDATE public.reference_options SET label = 'Rejected'        WHERE scope = 'itinerary_status' AND value = 'rejected';
UPDATE public.reference_options SET label = 'Completed'       WHERE scope = 'itinerary_status' AND value = 'completed';

-- 2. Expand client_enquiry_responses.workflow_status CHECK constraint
ALTER TABLE public.client_enquiry_responses
  DROP CONSTRAINT IF EXISTS client_enquiry_responses_workflow_status_check;

ALTER TABLE public.client_enquiry_responses
  ADD CONSTRAINT client_enquiry_responses_workflow_status_check
  CHECK (
    workflow_status IS NULL OR workflow_status IN (
      'submitted',
      'under_review',
      'itinerary_ready',
      'booked',
      'rejected',
      'completed'
    )
  );

-- 3. Backfill itineraries.client_id from linked enquiry responses when missing
UPDATE public.itineraries i
SET client_id = cer.client_id
FROM public.client_enquiry_responses cer
WHERE cer.converted_itinerary_id = i.id
  AND i.client_id IS NULL
  AND cer.client_id IS NOT NULL;

-- 4. Backfill client_enquiry_responses.workflow_status to match linked itineraries
UPDATE public.client_enquiry_responses cer
SET workflow_status = CASE LOWER(i.status)
  WHEN 'draft'           THEN 'submitted'
  WHEN 'submitted'       THEN 'submitted'
  WHEN 'proposed'        THEN 'under_review'
  WHEN 'under_review'    THEN 'under_review'
  WHEN 'sent'            THEN 'itinerary_ready'
  WHEN 'itinerary_ready' THEN 'itinerary_ready'
  WHEN 'booked'          THEN 'booked'
  WHEN 'confirmed'       THEN 'booked'
  WHEN 'rejected'        THEN 'rejected'
  WHEN 'cancelled'       THEN 'rejected'
  WHEN 'completed'       THEN 'completed'
  ELSE cer.workflow_status
END
FROM public.itineraries i
WHERE cer.converted_itinerary_id = i.id;
