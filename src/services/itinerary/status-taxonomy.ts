/**
 * status-taxonomy.ts
 *
 * Single source of truth for itinerary (CRM / The Lab) and lead (Leads / Client Portal)
 * status keys, unified display labels, and bidirectional mapping.
 *
 * Zero React imports — safe for server routes, services, hooks, and unit tests.
 */

export type CanonicalItineraryStatus =
  | 'draft'
  | 'proposed'
  | 'sent'
  | 'booked'
  | 'rejected'
  | 'completed';

export type LeadWorkflowStatus =
  | 'submitted'
  | 'under_review'
  | 'itinerary_ready'
  | 'booked'
  | 'rejected'
  | 'completed';

export interface StatusTaxonomyMeta {
  itineraryValue: CanonicalItineraryStatus;
  leadValue: LeadWorkflowStatus;
  label: string;
  description: string;
  isTerminal: boolean;
}

export const UNIFIED_STATUS_TAXONOMY: readonly StatusTaxonomyMeta[] = [
  {
    itineraryValue: 'draft',
    leadValue: 'submitted',
    label: 'New Enquiry',
    description: 'New enquiry awaiting initial triage',
    isTerminal: false,
  },
  {
    itineraryValue: 'proposed',
    leadValue: 'under_review',
    label: 'Under Review',
    description: 'Curating options & pricing',
    isTerminal: false,
  },
  {
    itineraryValue: 'sent',
    leadValue: 'itinerary_ready',
    label: 'Itinerary Ready',
    description: 'Proposal shared with client',
    isTerminal: false,
  },
  {
    itineraryValue: 'booked',
    leadValue: 'booked',
    label: 'Booked',
    description: 'Confirmed & locked in',
    isTerminal: false,
  },
  {
    itineraryValue: 'rejected',
    leadValue: 'rejected',
    label: 'Rejected',
    description: 'Declined or cancelled',
    isTerminal: true,
  },
  {
    itineraryValue: 'completed',
    leadValue: 'completed',
    label: 'Completed',
    description: 'Trip fulfilled and archived',
    isTerminal: true,
  },
] as const;

export const ACTIVE_PIPELINE_VALUES: readonly CanonicalItineraryStatus[] = [
  'draft',
  'proposed',
  'sent',
  'booked',
];

const UNIFIED_LABELS_BY_KEY: Record<string, string> = {
  draft: 'New Enquiry',
  submitted: 'New Enquiry',
  proposed: 'Under Review',
  under_review: 'Under Review',
  sent: 'Itinerary Ready',
  itinerary_ready: 'Itinerary Ready',
  booked: 'Booked',
  confirmed: 'Booked',
  rejected: 'Rejected',
  cancelled: 'Rejected',
  completed: 'Completed',
  'no active trips': 'No Active Trips',
};

/**
 * Normalizes any itinerary or lead status key (including legacy aliases like
 * "confirmed" / "cancelled" or lead keys) into the canonical `itineraries.status` key.
 */
export function normalizeItineraryStatus(status?: string | null): string {
  if (!status) return 'draft';
  const s = status.trim().toLowerCase();
  if (s === 'submitted') return 'draft';
  if (s === 'under_review') return 'proposed';
  if (s === 'itinerary_ready') return 'sent';
  if (s === 'confirmed') return 'booked';
  if (s === 'cancelled') return 'rejected';
  return s;
}

/**
 * Maps an `itineraries.status` value (or legacy/lead alias) to the
 * corresponding `client_enquiry_responses.workflow_status` value.
 */
export function itineraryToLeadWorkflowStatus(
  status?: string | null,
): LeadWorkflowStatus | null {
  if (!status) return null;
  const normalized = normalizeItineraryStatus(status);
  const match = UNIFIED_STATUS_TAXONOMY.find(
    (item) => item.itineraryValue === normalized,
  );
  return match ? match.leadValue : null;
}

/**
 * Maps a `client_enquiry_responses.workflow_status` value (or CRM alias)
 * to the corresponding `itineraries.status` value.
 */
export function leadWorkflowToItineraryStatus(
  workflowStatus?: string | null,
): CanonicalItineraryStatus {
  if (!workflowStatus) return 'draft';
  const s = workflowStatus.trim().toLowerCase();
  const match = UNIFIED_STATUS_TAXONOMY.find(
    (item) => item.leadValue === s || item.itineraryValue === s,
  );
  if (match) return match.itineraryValue;
  if (s === 'confirmed') return 'booked';
  if (s === 'cancelled') return 'rejected';
  return 'draft';
}

/**
 * Resolves the unified user-facing label for any itinerary or lead status key.
 */
export function getUnifiedStatusLabel(
  status?: string | null,
  referenceOptions?: Array<{ value: string; label: string }>,
): string {
  if (!status) return 'New Enquiry';
  const key = status.trim().toLowerCase();
  if (UNIFIED_LABELS_BY_KEY[key]) {
    return UNIFIED_LABELS_BY_KEY[key];
  }
  const refMatch = referenceOptions?.find(
    (opt) => opt.value.trim().toLowerCase() === key,
  );
  if (refMatch?.label) return refMatch.label;
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/**
 * Normalizes `reference_options(scope='itinerary_status')` (or builds default
 * options when empty) so CRM and The Lab always display unified labels.
 */
export function getNormalizedItineraryStatusOptions<
  T extends { value: string; label: string; metadata?: any },
>(
  referenceOptions: T[] = [],
  options?: { activeOnly?: boolean },
): Array<{ value: string; label: string; metadata?: any }> {
  const activeOnly = options?.activeOnly ?? false;
  const activeSet = new Set<string>(ACTIVE_PIPELINE_VALUES);

  if (referenceOptions.length > 0) {
    const filtered = activeOnly
      ? referenceOptions.filter((opt) =>
          activeSet.has(normalizeItineraryStatus(opt.value)),
        )
      : referenceOptions;

    return filtered.map((opt) => ({
      ...opt,
      label: getUnifiedStatusLabel(opt.value, referenceOptions),
    }));
  }

  const base = activeOnly
    ? UNIFIED_STATUS_TAXONOMY.filter((item) => !item.isTerminal)
    : UNIFIED_STATUS_TAXONOMY;

  return base.map((item) => ({
    value: item.itineraryValue,
    label: item.label,
  }));
}
