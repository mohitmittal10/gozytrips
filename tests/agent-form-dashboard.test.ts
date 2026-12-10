import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AgentEnquiryResponseItem } from "@/types/enquiry";
import {
  filterAndSortResponses,
  getTripDurationLabel,
  formatBudget,
} from "@/components/leads/constants";

// Mock Supabase clients before importing route handlers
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
    eq: vi.fn(() => chain),
    neq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => result),
    single: vi.fn(async () => result),
    then: (resolve: (val: any) => void) => resolve(result),
  };
  return chain;
}

describe("Agent Form Dashboard utilities", () => {
  const baseItems: AgentEnquiryResponseItem[] = [
    {
      id: "r1",
      form_id: "f1",
      client_user_id: "u1",
      client_id: null,
      client_email: "alice@example.com",
      client_name: "Alice Wonderland",
      status: "pending",
      workflow_status: "submitted",
      starting_location: "Mumbai",
      destinations: "Paris, Nice",
      ending_location: null,
      start_date: "2027-03-10",
      end_date: "2027-03-17",
      adult_pax: 2,
      child_pax: 0,
      infant_pax: 0,
      trip_type: "romantic",
      travel_methods: ["Flight"],
      must_include: "Louvre",
      avoid: null,
      leisure_time: true,
      leisure_day: null,
      travel_time_preference: "no_preference",
      budget: 250000,
      currency: "INR",
      special_requests: null,
      raw_payload: null,
      submitted_at: "2026-12-08T10:00:00.000Z",
      viewed_at: null,
      converted_at: null,
      converted_itinerary_id: null,
      unread_messages_count: 2,
      total_messages_count: 2,
      last_message_at: "2026-12-08T10:05:00.000Z",
      last_message_preview: "Hi there!",
      linked_itinerary: null,
    },
    {
      id: "r2",
      form_id: "f1",
      client_user_id: "u2",
      client_id: null,
      client_email: "bob@example.com",
      client_name: "Bob Builder",
      status: "converted",
      workflow_status: "itinerary_ready",
      starting_location: "Delhi",
      destinations: "Tokyo, Kyoto",
      ending_location: null,
      start_date: "2027-01-15",
      end_date: "2027-01-22",
      adult_pax: 4,
      child_pax: 1,
      infant_pax: 0,
      trip_type: "cultural",
      travel_methods: ["Flight", "Train"],
      must_include: null,
      avoid: null,
      leisure_time: false,
      leisure_day: null,
      travel_time_preference: "prefer_morning_travel",
      budget: 600000,
      currency: "INR",
      special_requests: "Vegetarian meals",
      raw_payload: null,
      submitted_at: "2026-12-05T10:00:00.000Z",
      viewed_at: "2026-12-05T12:00:00.000Z",
      converted_at: "2026-12-06T09:00:00.000Z",
      converted_itinerary_id: "itin-1",
      unread_messages_count: 0,
      total_messages_count: 1,
      last_message_at: null,
      last_message_preview: null,
      linked_itinerary: null,
    },
  ];

  it("filters by needs_action and search query", () => {
    const needsAction = filterAndSortResponses(baseItems, {
      search: "",
      filter: "needs_action",
      sort: "newest",
    });
    expect(needsAction.map((r) => r.id)).toEqual(["r1"]);

    const searchJapan = filterAndSortResponses(baseItems, {
      search: "kyoto",
      filter: "all",
      sort: "newest",
    });
    expect(searchJapan.map((r) => r.id)).toEqual(["r2"]);
  });

  it("sorts by start_date and budget_desc", () => {
    const byDate = filterAndSortResponses(baseItems, {
      search: "",
      filter: "all",
      sort: "start_date",
    });
    expect(byDate.map((r) => r.id)).toEqual(["r2", "r1"]);

    const byBudget = filterAndSortResponses(baseItems, {
      search: "",
      filter: "all",
      sort: "budget_desc",
    });
    expect(byBudget.map((r) => r.id)).toEqual(["r2", "r1"]);
  });

  it("computes trip duration and formatted budget", () => {
    expect(getTripDurationLabel("2027-03-10", "2027-03-17")).toBe("7N / 8D");
    expect(getTripDurationLabel(null, "2027-03-17")).toBeNull();
    expect(formatBudget(150000, "INR")).toBe("₹1,50,000");
    expect(formatBudget(null, "INR")).toBeNull();
  });
});

describe("Portal access & Agent form API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows owning travel agent through form link even when form is draft", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/public/[shareToken]/access/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "agent-1" } } });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: {
            id: "form-1",
            title: "VIP Bali",
            description: null,
            status: "draft",
            expires_at: null,
            user_id: "agent-1",
          },
          error: null,
        });
      }
      if (table === "user_profiles") {
        return makeQueryChain({ data: { full_name: "Maya Travels", avatar_url: null } });
      }
      if (table === "agency_settings") {
        return makeQueryChain({ data: { brand_name: "Maya Luxury" } });
      }
      return makeQueryChain({ data: null });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ shareToken: "validtoken12345" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.viewerRole).toBe("agent_owner");
    expect(body.isFormActive).toBe(false);
    expect(body.form.agent_brand_name).toBe("Maya Luxury");
  });

  it("blocks non-owner visitors when form is draft (410)", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/public/[shareToken]/access/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "client-99" } } });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: {
            id: "form-1",
            title: "VIP Bali",
            description: null,
            status: "draft",
            expires_at: null,
            user_id: "agent-1",
          },
          error: null,
        });
      }
      return makeQueryChain({ data: null });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ shareToken: "validtoken12345" }),
    });
    expect(res.status).toBe(410);
  });

  it("returns 403 on agent dashboard endpoint if caller does not own the form", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/agent/[shareToken]/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "other-user" } }, error: null });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: {
            id: "form-1",
            user_id: "agent-1",
            title: "VIP Bali",
            share_token: "validtoken12345",
          },
          error: null,
        });
      }
      return makeQueryChain({ data: null });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ shareToken: "validtoken12345" }),
    });
    expect(res.status).toBe(403);
  });

  it("returns enriched responses, unread counts, and metrics for owning agent", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/agent/[shareToken]/route");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "agent-1", email: "agent@maya.travel" } },
      error: null,
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: {
            id: "form-1",
            user_id: "agent-1",
            client_id: null,
            title: "Summer Europe",
            description: null,
            share_token: "validtoken12345",
            status: "active",
            expires_at: null,
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
            clients: null,
          },
          error: null,
        });
      }
      if (table === "user_profiles") {
        return makeQueryChain({ data: { full_name: "Maya", company_name: "Maya Co", avatar_url: null } });
      }
      if (table === "agency_settings") {
        return makeQueryChain({ data: { brand_name: "Maya Holidays", default_currency: "INR" } });
      }
      if (table === "client_enquiry_responses") {
        return makeQueryChain({
          data: [
            {
              id: "resp-1",
              form_id: "form-1",
              client_email: "c1@test.com",
              client_name: "Client One",
              status: "pending",
              workflow_status: "submitted",
              adult_pax: 2,
              child_pax: 0,
              infant_pax: 0,
              budget: 120000,
              currency: "INR",
              converted_itinerary_id: "itin-1",
              submitted_at: "2026-12-08T10:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "itineraries") {
        return makeQueryChain({
          data: [
            {
              id: "itin-1",
              title: "Swiss Alps 7D",
              destinations: "Zurich, Lucerne",
              start_date: "2027-05-01",
              end_date: "2027-05-07",
              status: "sent",
              client_price: 135000,
              currency: "INR",
              share_token: "itinshare",
              share_enabled: true,
              updated_at: "2026-12-08T12:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "client_messages") {
        return makeQueryChain({
          data: [
            {
              response_id: "resp-1",
              sender_role: "client",
              is_read: false,
              body: "Looking forward!",
              created_at: "2026-12-08T11:00:00Z",
            },
            {
              response_id: "resp-1",
              sender_role: "agent",
              is_read: true,
              body: "Got it!",
              created_at: "2026-12-08T10:30:00Z",
            },
          ],
          error: null,
        });
      }
      return makeQueryChain({ data: [] });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ shareToken: "validtoken12345" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agent.brand_name).toBe("Maya Holidays");
    expect(body.metrics.totalResponses).toBe(1);
    expect(body.metrics.pendingCount).toBe(1);
    expect(body.metrics.unreadMessagesTotal).toBe(1);
    expect(body.metrics.pipelineValueByCurrency.INR).toBe(120000);
    expect(body.responses[0].unread_messages_count).toBe(1);
    expect(body.responses[0].total_messages_count).toBe(2);
    expect(body.responses[0].linked_itinerary.title).toBe("Swiss Alps 7D");
  });

  it("returns 401 on consolidated leads endpoint when unauthenticated", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/agent/route");
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("aggregates multiple forms and leads on consolidated /api/enquiry-forms/agent", async () => {
    const { GET } = await import("@/app/api/enquiry-forms/agent/route");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "agent-1", email: "agent@maya.travel" } },
      error: null,
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return makeQueryChain({ data: { full_name: "Maya", company_name: "Maya Co", avatar_url: null } });
      }
      if (table === "agency_settings") {
        return makeQueryChain({ data: { brand_name: "Maya Holidays", default_currency: "INR" } });
      }
      if (table === "client_enquiry_forms") {
        return makeQueryChain({
          data: [
            {
              id: "form-1",
              user_id: "agent-1",
              client_id: null,
              title: "Europe Honeymoon",
              description: null,
              share_token: "token1111111111",
              status: "active",
              expires_at: null,
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-01T00:00:00Z",
              clients: null,
            },
            {
              id: "form-2",
              user_id: "agent-1",
              client_id: null,
              title: "Bali Family",
              description: null,
              share_token: "token2222222222",
              status: "draft",
              expires_at: null,
              created_at: "2026-12-02T00:00:00Z",
              updated_at: "2026-12-02T00:00:00Z",
              clients: null,
            },
          ],
          error: null,
        });
      }
      if (table === "client_enquiry_responses") {
        return makeQueryChain({
          data: [
            {
              id: "resp-1",
              form_id: "form-1",
              client_email: "c1@test.com",
              client_name: "Client One",
              status: "pending",
              workflow_status: "submitted",
              adult_pax: 2,
              child_pax: 0,
              infant_pax: 0,
              budget: 150000,
              currency: "INR",
              converted_itinerary_id: null,
              submitted_at: "2026-12-08T10:00:00Z",
            },
            {
              id: "resp-2",
              form_id: "form-2",
              client_email: "c2@test.com",
              client_name: "Client Two",
              status: "viewed",
              workflow_status: "booked",
              adult_pax: 4,
              child_pax: 0,
              infant_pax: 0,
              budget: 200000,
              currency: "INR",
              converted_itinerary_id: null,
              submitted_at: "2026-12-07T10:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "itineraries") {
        return makeQueryChain({ data: [], error: null });
      }
      if (table === "client_messages") {
        return makeQueryChain({ data: [], error: null });
      }
      return makeQueryChain({ data: [] });
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.forms).toHaveLength(2);
    expect(body.forms[0].response_count).toBe(1);
    expect(body.forms[1].response_count).toBe(1);
    expect(body.responses).toHaveLength(2);
    expect(body.responses[0].form_title).toBe("Europe Honeymoon");
    expect(body.responses[1].form_title).toBe("Bali Family");
    expect(body.metrics.totalResponses).toBe(2);
    expect(body.metrics.bookedCount).toBe(1);
    expect(body.metrics.pipelineValueByCurrency.INR).toBe(350000);
  });
});
