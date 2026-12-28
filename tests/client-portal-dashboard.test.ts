import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildTripCopySummary,
  computePricingSummary,
  formatDateRange,
  formatFriendlyDateRange,
  formatPaxSummary,
  getFriendlyNightsLabel,
  getFriendlyStageCopy,
  type EnquiryResponseData,
} from "@/app/client-portal/[shareToken]/components/portal-utils";

const mockGetUser = vi.fn();
const mockAdminFrom = vi.fn();
const mockServerFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServerComponentClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockServerFrom,
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

function makeQueryChain(result: any) {
  const chain: any = {
    select: vi.fn(() => chain),
    update: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    neq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    range: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => result),
    single: vi.fn(async () => result),
    then: (resolve: (val: any) => void) => resolve(result),
  };
  return chain;
}

describe("Client Portal utilities", () => {
  it("computes client-safe pricing summary and milestones accurately", () => {
    const summary = computePricingSummary({
      id: "itin-1",
      currency: "INR",
      adult_pax: 2,
      child_pax: 1,
      infant_pax: 0,
      client_price: 118000,
      tax_percentage: 18,
      markup_type: "percentage",
      markup_value: 10,
      pricing: {
        manualOptions: [
          { name: "Flights", category: "Flights", amount: 20000, type: "per-person" },
          { name: "Boutique Stay", category: "Accommodation", amount: 30000, type: "total" },
        ],
        milestones: [
          { label: "Booking Deposit", percentage: 30, dueDate: "2027-01-10" },
          { label: "Balance", percentage: 70, dueDate: "2027-02-01" },
        ],
      },
    });

    expect(summary.currencySymbol).toBe("₹");
    expect(summary.totalPax).toBe(3);
    expect(summary.clientPrice).toBe(118000);
    expect(Math.round(summary.costWithMarkup)).toBe(100000);
    expect(Math.round(summary.taxAmount)).toBe(18000);
    expect(Math.round(summary.perPerson)).toBe(Math.round(118000 / 3));
    expect(summary.lineItems).toHaveLength(2);
    expect(summary.lineItems[0].isPerPerson).toBe(true);
    expect(summary.lineItems[0].amount).toBe(66000); // 20000 * 3 + 10%
    expect(summary.milestones[0].amount).toBe(35400);
    expect(summary.milestones[1].amount).toBe(82600);
  });

  it("formats pax summary, date range, and copyable trip brief", () => {
    expect(formatPaxSummary(2, 1, 0)).toBe("2 Adults · 1 Child");
    expect(formatDateRange("2027-03-10", "2027-03-15")).toContain("→");
    expect(formatFriendlyDateRange("2027-03-10", "2027-03-15")).toContain("–");
    expect(getFriendlyNightsLabel("2027-03-10", "2027-03-15")).toBe("5 nights");
    expect(getFriendlyStageCopy("itinerary_ready", "Maya Travels").badgeLabel).toBe("Trip plan ready");

    const response: EnquiryResponseData = {
      id: "r-1",
      form_id: "f-1",
      client_name: "Aarav Mehta",
      client_email: "aarav@example.com",
      starting_location: "Mumbai",
      destinations: "Tokyo, Kyoto",
      ending_location: null,
      start_date: "2027-03-10",
      end_date: "2027-03-15",
      adult_pax: 2,
      child_pax: 0,
      infant_pax: 0,
      trip_type: "cultural",
      travel_methods: ["Flight", "Train"],
      must_include: "TeamLab",
      avoid: null,
      leisure_time: true,
      leisure_day: null,
      travel_time_preference: "no_preference",
      budget: 350000,
      currency: "INR",
      special_requests: "Window seats",
      submitted_at: "2026-12-10T10:00:00.000Z",
      agent_note: null,
      agent_note_updated_at: null,
      itinerary_share_url: null,
      workflow_status: "under_review",
      converted_itinerary_id: null,
      itinerary_visible_to_client: false,
      itinerary_last_pushed_at: null,
    };

    const brief = buildTripCopySummary(response, "GozyTrips");
    expect(brief).toContain("Trip Enquiry · GozyTrips");
    expect(brief).toContain("Destination: Tokyo, Kyoto");
    expect(brief).toContain("Origin: Mumbai");
    expect(brief).toContain("5N / 6D");
    expect(brief).toContain("Transport: Flight, Train");
  });
});

describe("Client Portal optimized API behaviors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns hydrated existingResponse on /access for authenticated client visitors", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/public/[shareToken]/access/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "client-1" } } });

    const hydratedResponse = {
      id: "resp-123",
      form_id: "form-1",
      client_name: "Priya",
      client_email: "priya@example.com",
      destinations: "Bali",
      workflow_status: "under_review",
    };

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: {
            id: "form-1",
            title: "Bali Escape",
            description: null,
            status: "active",
            expires_at: null,
            user_id: "agent-1",
          },
          error: null,
        });
      }
      if (table === "user_profiles") {
        return makeQueryChain({ data: { full_name: "Agent", avatar_url: null } });
      }
      if (table === "agency_settings") {
        return makeQueryChain({ data: { brand_name: "Wander Studio" } });
      }
      if (table === "client_enquiry_responses") {
        return makeQueryChain({ data: hydratedResponse, error: null });
      }
      return makeQueryChain({ data: null });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ shareToken: "validtoken12345" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.viewerRole).toBe("client");
    expect(body.existingResponseId).toBe("resp-123");
    expect(body.existingResponse).toEqual(hydratedResponse);
  });

  it("defers marking messages as read when GET /api/messages/[responseId]?markRead=0", async () => {
    const { GET } = await import("@/app/api/messages/[responseId]/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "client-1" } }, error: null });

    const updateSpy = vi.fn(() => makeQueryChain({ error: null }));
    mockAdminFrom.mockImplementation(() => ({
      update: updateSpy,
    }));

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_responses") {
        return makeQueryChain({
          data: {
            id: "resp-123",
            client_user_id: "client-1",
            form_id: "form-1",
            client_enquiry_forms: { user_id: "agent-1" },
          },
          error: null,
        });
      }
      if (table === "client_messages") {
        return makeQueryChain({
          data: [
            {
              id: "msg-1",
              response_id: "resp-123",
              sender_role: "agent",
              sender_id: "agent-1",
              body: "Hello!",
              is_read: false,
              created_at: "2026-12-16T10:00:00.000Z",
            },
          ],
          error: null,
        });
      }
      return makeQueryChain({ data: null });
    });

    const res = await GET(new Request("http://localhost/api/messages/resp-123?markRead=0"), {
      params: Promise.resolve({ responseId: "resp-123" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.messages).toHaveLength(1);
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
