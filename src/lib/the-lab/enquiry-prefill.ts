import type { ClientEnquiryResponse, TravelTimePreference, TripType } from "@/types/enquiry";
import { defaultPricingConfig, DEFAULT_CURRENCY, type PricingConfig } from "@/types/pricing";
import type { ActiveLabTab, TheLabFormValues } from "@/types/the-lab";
import { sanitizeText } from "@/lib/security/input-sanitizer";

const VALID_TRIP_TYPES = new Set<TripType>([
  "adventurous",
  "scenic",
  "relaxed",
  "cultural",
  "romantic",
  "family",
  "foodie",
]);

const VALID_TRAVEL_TIME_PREFS = new Set<TravelTimePreference>([
  "no_preference",
  "avoid_night_travel",
  "prefer_morning_travel",
  "prefer_afternoon_travel",
  "prefer_night_travel",
]);

const VALID_LAB_TABS: readonly ActiveLabTab[] = [
  "new",
  "itinerary",
  "flights-hotels",
  "inclusions",
  "pricing",
  "history",
];

export type LabFormStepStatus = "complete" | "incomplete" | "optional";

export interface EnquiryPrefillContext {
  responseId: string;
  formId: string;
  clientName: string;
  clientEmail: string;
  adultPax: number;
  childPax: number;
  infantPax: number;
  budget: number | null;
  currency: string;
  specialRequests: string | null;
  workflowStatus: string;
  convertedItineraryId: string | null;
  rawResponse: ClientEnquiryResponse;
}

/**
 * Parses a YYYY-MM-DD date string or Date/ISO timestamp into a local Date
 * without UTC off-by-one-day shifts. Returns undefined when missing/invalid.
 */
export function parseEnquiryDate(raw: string | Date | null | undefined): Date | undefined {
  if (!raw) return undefined;
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? undefined : new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parsed = new Date(`${trimmed}T00:00:00`);
      return isNaN(parsed.getTime()) ? undefined : parsed;
    }
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
}

/**
 * Combines client `must_include` and `special_requests` into a single
 * 500-char-safe `mustInclude` string so AI generation honors special requests.
 */
export function buildMustIncludeFromEnquiry(
  mustInclude?: string | null,
  specialRequests?: string | null
): string {
  const must = (mustInclude || "").trim();
  const special = (specialRequests || "").trim();

  if (!must && !special) return "";
  if (!special) return sanitizeText(must, 500);
  if (!must) return sanitizeText(special, 500);
  if (must.toLowerCase().includes(special.toLowerCase())) {
    return sanitizeText(must, 500);
  }
  return sanitizeText(`${must}\nSpecial requests: ${special}`, 500);
}

/**
 * Maps a `ClientEnquiryResponse` DB row to `TheLabFormValues` for form prefill.
 */
export function mapEnquiryResponseToLabForm(
  response: ClientEnquiryResponse,
  defaultMealPlan = "CP"
): Partial<TheLabFormValues> {
  const startingLocation = (response.starting_location || "").trim();
  const destinations = (response.destinations || "").trim();
  const endingLocation = (response.ending_location || startingLocation).trim();

  const startDate = parseEnquiryDate(response.start_date);
  const parsedEndDate = parseEnquiryDate(response.end_date);
  const endDate =
    startDate && parsedEndDate && parsedEndDate <= startDate ? undefined : parsedEndDate;

  const rawTripType = response.trip_type as TripType | null;
  const tripType: TripType = rawTripType && VALID_TRIP_TYPES.has(rawTripType) ? rawTripType : "relaxed";

  const rawTimePref = response.travel_time_preference as TravelTimePreference | null;
  const travelTimePreference: TravelTimePreference =
    rawTimePref && VALID_TRAVEL_TIME_PREFS.has(rawTimePref) ? rawTimePref : "no_preference";

  const rawPayload = (response.raw_payload || {}) as Record<string, any>;
  const mealPlan =
    (typeof response.meal_plan === "string" && response.meal_plan.trim()) ||
    (typeof rawPayload.mealPlan === "string" && rawPayload.mealPlan.trim()) ||
    (typeof rawPayload.meal_plan === "string" && rawPayload.meal_plan.trim()) ||
    defaultMealPlan ||
    "CP";

  const daywiseDestinations =
    typeof rawPayload.daywiseDestinations === "string" ? rawPayload.daywiseDestinations : "";

  return {
    startingLocation,
    destinations,
    endingLocation,
    startDate,
    endDate,
    tripType,
    travelMethods: Array.isArray(response.travel_methods) ? response.travel_methods : [],
    mustInclude: buildMustIncludeFromEnquiry(response.must_include, response.special_requests),
    avoid: (response.avoid || "").trim(),
    leisureTime: Boolean(response.leisure_time),
    leisureDay: response.leisure_day ?? undefined,
    travelTimePreference,
    mealPlan,
    daywiseDestinations,
    hotels: [],
  };
}

/**
 * Builds rich enquiry metadata shown during review and preserved through generation.
 */
export function buildEnquiryPrefillContext(
  response: ClientEnquiryResponse
): EnquiryPrefillContext {
  const workflowStatus = (response as any).workflow_status || "submitted";
  return {
    responseId: response.id,
    formId: response.form_id,
    clientName: response.client_name || response.client_email || "Client",
    clientEmail: response.client_email || "",
    adultPax: typeof response.adult_pax === "number" ? response.adult_pax : 2,
    childPax: typeof response.child_pax === "number" ? response.child_pax : 0,
    infantPax: typeof response.infant_pax === "number" ? response.infant_pax : 0,
    budget: response.budget ?? null,
    currency: response.currency || DEFAULT_CURRENCY,
    specialRequests: response.special_requests || null,
    workflowStatus,
    convertedItineraryId: response.converted_itinerary_id || null,
    rawResponse: response,
  };
}

/**
 * Seeds initial pricing config from enquiry pax and currency + agency defaults.
 */
export function buildEnquiryInitialPricing(
  response: ClientEnquiryResponse,
  agencySettings?: any
): PricingConfig {
  return {
    ...defaultPricingConfig,
    currency: (response.currency || agencySettings?.default_currency || DEFAULT_CURRENCY) as any,
    markupType: agencySettings?.default_markup_type || defaultPricingConfig.markupType,
    markupValue:
      typeof agencySettings?.default_markup_value === "number"
        ? agencySettings.default_markup_value
        : defaultPricingConfig.markupValue,
    taxPercentage:
      typeof agencySettings?.default_tax_percentage === "number"
        ? agencySettings.default_tax_percentage
        : defaultPricingConfig.taxPercentage,
    adultPax: typeof response.adult_pax === "number" ? response.adult_pax : defaultPricingConfig.adultPax,
    childPax: typeof response.child_pax === "number" ? response.child_pax : defaultPricingConfig.childPax,
    infantPax: typeof response.infant_pax === "number" ? response.infant_pax : defaultPricingConfig.infantPax,
    milestones: defaultPricingConfig.milestones,
  };
}

/**
 * Computes completion/attention status per Lab form section for top navigation.
 */
export function getLabStepStatuses(
  values: Partial<TheLabFormValues>
): Record<string, LabFormStepStatus> {
  const hasStart = Boolean(values.startingLocation && values.startingLocation.trim().length >= 2);
  const hasDest = Boolean(values.destinations && values.destinations.trim().length >= 2);
  const destinationsOk = hasStart && hasDest;

  const sDate = parseEnquiryDate(values.startDate as any);
  const eDate = parseEnquiryDate(values.endDate as any);
  const datesOk = Boolean(sDate && eDate && eDate > sDate);

  const hasDaywise = Boolean(values.daywiseDestinations && values.daywiseDestinations.trim().length > 0);
  const hasStays = Boolean(
    Array.isArray(values.hotels) &&
      values.hotels.some((h) => h && typeof h.name === "string" && h.name.trim().length > 0)
  );

  return {
    destinations: destinationsOk ? "complete" : "incomplete",
    dates: datesOk ? "complete" : "incomplete",
    daywise: hasDaywise ? "complete" : "optional",
    preferences: "complete",
    stays: hasStays ? "complete" : "optional",
    review: destinationsOk && datesOk ? "complete" : "incomplete",
  };
}

/**
 * Resolves which Lab tab should be active on mount/URL sync so `?enquiry=`
 * always opens directly on `'new'` instead of a stale localStorage tab.
 */
export function resolveInitialLabTab({
  urlTab,
  hasEnquiry,
  hasItinerary,
  storedTab,
}: {
  urlTab?: string | null;
  hasEnquiry: boolean;
  hasItinerary: boolean;
  storedTab?: string | null;
}): ActiveLabTab {
  if (urlTab && VALID_LAB_TABS.includes(urlTab as ActiveLabTab)) {
    return urlTab as ActiveLabTab;
  }
  if (hasEnquiry && !hasItinerary) {
    return "new";
  }
  if (hasItinerary) {
    return "itinerary";
  }
  if (storedTab && VALID_LAB_TABS.includes(storedTab as ActiveLabTab)) {
    return storedTab as ActiveLabTab;
  }
  return "new";
}
