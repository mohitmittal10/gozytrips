/**
 * @fileOverview TypeScript types for the Client Enquiry Forms feature.
 *
 * These types align with the DB schema in:
 *   supabase/migrations/20260601000000_add_client_enquiry_forms.sql
 *
 * Response fields mirror TheLabFormValues (src/types/the-lab.ts) for 1:1
 * conversion into The Lab itinerary generation form.
 */

// ── DB Row types ───────────────────────────────────────────────────────────────

export type EnquiryFormStatus = 'draft' | 'active' | 'expired' | 'archived';
export type EnquiryResponseStatus = 'pending' | 'viewed' | 'converted' | 'archived';
export type WorkflowStatus =
  | 'submitted'
  | 'under_review'
  | 'itinerary_ready'
  | 'booked'
  | 'rejected'
  | 'completed';

export type TripType =
  | 'adventurous' | 'scenic' | 'relaxed' | 'cultural'
  | 'romantic' | 'family' | 'foodie';

export type TravelTimePreference =
  | 'no_preference' | 'avoid_night_travel'
  | 'prefer_morning_travel' | 'prefer_afternoon_travel' | 'prefer_night_travel';

export interface ClientEnquiryForm {
  id: string;
  user_id: string;
  client_id: string | null;
  title: string;
  description: string | null;
  share_token: string;
  status: EnquiryFormStatus;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields (from API)
  client_name?: string | null;
  response_count?: number;
}

export interface ClientEnquiryResponse {
  id: string;
  form_id: string;
  client_user_id: string | null;
  client_id: string | null;
  client_email: string;
  client_name: string | null;
  status: EnquiryResponseStatus;
  // Itinerary fields (mirror TheLabFormValues)
  starting_location: string | null;
  destinations: string | null;
  ending_location: string | null;
  start_date: string | null;   // ISO date string "YYYY-MM-DD"
  end_date: string | null;
  adult_pax: number;
  child_pax: number;
  infant_pax: number;
  trip_type: TripType | null;
  travel_methods: string[];
  must_include: string | null;
  avoid: string | null;
  leisure_time: boolean;
  leisure_day: number | null;
  travel_time_preference: TravelTimePreference | null;
  meal_plan?: string | null;
  // Client-only extras
  budget: number | null;
  currency: string;
  special_requests: string | null;
  raw_payload: Record<string, unknown> | null;
  // Timestamps
  submitted_at: string;
  viewed_at: string | null;
  converted_at: string | null;
  converted_itinerary_id: string | null;
}

// ── API request / response shapes ─────────────────────────────────────────────

export interface CreateEnquiryFormPayload {
  title: string;
  description?: string;
  client_id?: string;
  expires_at?: string;
  status?: EnquiryFormStatus;
}

export interface SubmitEnquiryResponsePayload {
  // Identity
  client_email: string;
  client_name?: string;
  // Itinerary
  starting_location?: string;
  destinations?: string;
  ending_location?: string;
  start_date?: string;
  end_date?: string;
  adult_pax?: number;
  child_pax?: number;
  infant_pax?: number;
  trip_type?: TripType;
  travel_methods?: string[];
  must_include?: string;
  avoid?: string;
  leisure_time?: boolean;
  leisure_day?: number;
  travel_time_preference?: TravelTimePreference;
  budget?: number;
  currency?: string;
  special_requests?: string;
}

// ── Client portal session (stored in httpOnly cookie) ─────────────────────────

export interface ClientPortalSession {
  userId: string;
  email: string;
  formId: string;
  exp: number; // epoch seconds
}

// ── Public form metadata (safe subset returned to the portal page) ─────────────

export interface PublicEnquiryFormMeta {
  id: string;
  title: string;
  description: string | null;
  status: EnquiryFormStatus;
  expires_at: string | null;
  // Agent brand info (non-sensitive)
  agent_brand_name: string | null;
  agent_avatar_url: string | null;
}

// ── Agent Form Dashboard types (accessible via form link) ─────────────────────

export type PortalViewerRole = 'agent_owner' | 'client' | 'anonymous';

export interface ClientPortalEnquiryResponse {
  id: string;
  form_id: string;
  client_name: string | null;
  client_email: string;
  starting_location: string | null;
  destinations: string | null;
  ending_location: string | null;
  start_date: string | null;
  end_date: string | null;
  adult_pax: number;
  child_pax: number;
  infant_pax: number;
  trip_type: string | null;
  travel_methods: string[];
  must_include: string | null;
  avoid: string | null;
  leisure_time: boolean;
  leisure_day: number | null;
  travel_time_preference: string | null;
  meal_plan?: string | null;
  budget: number | null;
  currency: string;
  special_requests: string | null;
  submitted_at: string;
  agent_note: string | null;
  agent_note_updated_at: string | null;
  itinerary_share_url: string | null;
  workflow_status: WorkflowStatus;
  converted_itinerary_id: string | null;
  itinerary_visible_to_client: boolean;
  itinerary_last_pushed_at: string | null;
}

export interface PortalAccessResponse {
  viewerRole: PortalViewerRole;
  authenticated: boolean;
  isFormActive: boolean;
  existingResponseId: string | null;
  existingResponse?: ClientPortalEnquiryResponse | null;
  form: PublicEnquiryFormMeta;
}

export interface LabItinerarySummary {
  id: string;
  title: string | null;
  destinations: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string | null;
  client_price: number | null;
  currency: string | null;
  share_token: string | null;
  share_enabled: boolean | null;
  updated_at: string;
}

export interface AgentEnquiryResponseItem extends ClientEnquiryResponse {
  form_title?: string;
  form_share_token?: string;
  workflow_status?: WorkflowStatus;
  agent_note?: string | null;
  agent_note_updated_at?: string | null;
  itinerary_share_url?: string | null;
  itinerary_visible_to_client?: boolean;
  itinerary_last_pushed_at?: string | null;
  unread_messages_count: number;
  total_messages_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  linked_itinerary: LabItinerarySummary | null;
}

export interface AgentFormMetrics {
  totalResponses: number;
  pendingCount: number;
  underReviewCount: number;
  itineraryReadyCount: number;
  bookedCount: number;
  convertedCount: number;
  unreadMessagesTotal: number;
  conversionRate: number;
  pipelineValueByCurrency: Record<string, number>;
}

export interface AgentFormDashboardData {
  form: ClientEnquiryForm;
  agent: {
    brand_name: string;
    full_name: string | null;
    avatar_url: string | null;
    email: string | null;
    phone: string | null;
    default_currency: string;
  };
  responses: AgentEnquiryResponseItem[];
  labItineraries: LabItinerarySummary[];
  metrics: AgentFormMetrics;
}

export interface AgentLeadsWorkspaceData {
  forms: ClientEnquiryForm[];
  agent: {
    brand_name: string;
    full_name: string | null;
    avatar_url: string | null;
    email: string | null;
    phone: string | null;
    default_currency: string;
  };
  responses: AgentEnquiryResponseItem[];
  labItineraries: LabItinerarySummary[];
  metrics: AgentFormMetrics;
}


