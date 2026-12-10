import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  normalizeItineraryStatus,
  itineraryToLeadWorkflowStatus,
  leadWorkflowToItineraryStatus,
  getUnifiedStatusLabel,
  getNormalizedItineraryStatusOptions,
} from "@/services/itinerary/status-taxonomy";

const mockGetUser = vi.fn();
const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({})),
}));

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

import { updateItineraryStatus } from "@/services/itinerary/ItineraryService";

function makeSupabaseMock(handlers: Record<string, (op: string, payload?: any) => any>) {
  return {
    from: vi.fn((table: string) => {
      const state: { op: string; payload?: any; filters: Record<string, any> } = {
        op: "select",
        filters: {},
      };
      const chain: any = {
        select: vi.fn(() => {
          if (state.op !== "update" && state.op !== "insert") state.op = "select";
          return chain;
        }),
        update: vi.fn((payload: any) => {
          state.op = "update";
          state.payload = payload;
          return chain;
        }),
        insert: vi.fn((payload: any) => {
          state.op = "insert";
          state.payload = payload;
          return chain;
        }),
        eq: vi.fn((col: string, val: any) => {
          state.filters[col] = val;
          return chain;
        }),
        single: vi.fn(async () => handlers[table]?.(state.op, { ...state.payload, _filters: state.filters }) ?? { data: null, error: null }),
        maybeSingle: vi.fn(async () => handlers[table]?.(state.op, { ...state.payload, _filters: state.filters }) ?? { data: null, error: null }),
        then: (resolve: (val: any) => void) =>
          resolve(handlers[table]?.(state.op, { ...state.payload, _filters: state.filters }) ?? { data: null, error: null }),
      };
      return chain;
    }),
  };
}

describe("Unified CRM & Leads status taxonomy", () => {
  it("normalizes CRM, Leads, and legacy status keys into canonical itinerary keys", () => {
    expect(normalizeItineraryStatus("draft")).toBe("draft");
    expect(normalizeItineraryStatus("submitted")).toBe("draft");
    expect(normalizeItineraryStatus("proposed")).toBe("proposed");
    expect(normalizeItineraryStatus("under_review")).toBe("proposed");
    expect(normalizeItineraryStatus("sent")).toBe("sent");
    expect(normalizeItineraryStatus("itinerary_ready")).toBe("sent");
    expect(normalizeItineraryStatus("booked")).toBe("booked");
    expect(normalizeItineraryStatus("confirmed")).toBe("booked");
    expect(normalizeItineraryStatus("rejected")).toBe("rejected");
    expect(normalizeItineraryStatus("cancelled")).toBe("rejected");
    expect(normalizeItineraryStatus("completed")).toBe("completed");
  });

  it("maps bidirectionally between itinerary statuses and lead workflow statuses", () => {
    const pairs = [
      ["draft", "submitted"],
      ["proposed", "under_review"],
      ["sent", "itinerary_ready"],
      ["booked", "booked"],
      ["rejected", "rejected"],
      ["completed", "completed"],
    ] as const;

    for (const [itinStatus, leadStatus] of pairs) {
      expect(itineraryToLeadWorkflowStatus(itinStatus)).toBe(leadStatus);
      expect(leadWorkflowToItineraryStatus(leadStatus)).toBe(itinStatus);
    }
    expect(itineraryToLeadWorkflowStatus("confirmed")).toBe("booked");
    expect(itineraryToLeadWorkflowStatus("cancelled")).toBe("rejected");
  });

  it("resolves identical unified display labels regardless of CRM or Leads key or stale DB labels", () => {
    const staleReferenceOptions = [
      { value: "draft", label: "Draft" },
      { value: "proposed", label: "Proposed" },
      { value: "sent", label: "Sent" },
      { value: "booked", label: "Booked" },
      { value: "rejected", label: "Rejected" },
      { value: "completed", label: "Completed" },
    ];

    expect(getUnifiedStatusLabel("draft", staleReferenceOptions)).toBe("New Enquiry");
    expect(getUnifiedStatusLabel("submitted")).toBe("New Enquiry");
    expect(getUnifiedStatusLabel("proposed", staleReferenceOptions)).toBe("Under Review");
    expect(getUnifiedStatusLabel("under_review")).toBe("Under Review");
    expect(getUnifiedStatusLabel("sent", staleReferenceOptions)).toBe("Itinerary Ready");
    expect(getUnifiedStatusLabel("itinerary_ready")).toBe("Itinerary Ready");
    expect(getUnifiedStatusLabel("booked", staleReferenceOptions)).toBe("Booked");
    expect(getUnifiedStatusLabel("confirmed")).toBe("Booked");
    expect(getUnifiedStatusLabel("rejected")).toBe("Rejected");
    expect(getUnifiedStatusLabel("cancelled")).toBe("Rejected");
    expect(getUnifiedStatusLabel("completed")).toBe("Completed");

    const activeOpts = getNormalizedItineraryStatusOptions(staleReferenceOptions, { activeOnly: true });
    expect(activeOpts.map((o) => o.label)).toEqual([
      "New Enquiry",
      "Under Review",
      "Itinerary Ready",
      "Booked",
    ]);
  });
});

describe("Bidirectional status synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updateItineraryStatus syncs all 6 stages (including rejected and completed) to client_enquiry_responses", async () => {
    const syncedUpdates: any[] = [];
    const sb = makeSupabaseMock({
      itineraries: (op) => {
        if (op === "select") return { data: { status: "sent" }, error: null };
        return { data: null, error: null };
      },
      client_enquiry_responses: (op, payload) => {
        if (op === "update") syncedUpdates.push(payload);
        return { data: null, error: null };
      },
      itinerary_status_events: () => ({ data: null, error: null }),
    });

    await updateItineraryStatus("trip-1", "rejected", sb as any, "agent-1");
    await updateItineraryStatus("trip-1", "completed", sb as any, "agent-1");
    await updateItineraryStatus("trip-1", "proposed", sb as any, "agent-1");

    expect(syncedUpdates.map((u) => u.workflow_status)).toEqual([
      "rejected",
      "completed",
      "under_review",
    ]);
  });

  it("PATCH response route syncs workflow_status + backfills client_id when linking an itinerary", async () => {
    const { PATCH } = await import(
      "@/app/api/enquiry-forms/[formId]/responses/[responseId]/route"
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: "agent-1" } }, error: null });

    const serverUpdates: any[] = [];
    const adminUpdates: Record<string, any[]> = {
      itineraries: [],
      client_enquiry_responses: [],
      itinerary_status_events: [],
    };

    const makeChain = (table: string, store: Record<string, any[]>) => {
      let op = "select";
      let payload: any;
      const chain: any = {
        select: vi.fn(() => chain),
        update: vi.fn((p: any) => {
          op = "update";
          payload = p;
          return chain;
        }),
        insert: vi.fn((p: any) => {
          op = "insert";
          payload = p;
          return chain;
        }),
        eq: vi.fn(() => chain),
        maybeSingle: vi.fn(async () => {
          if (table === "client_enquiry_forms") return { data: { id: "form-1" }, error: null };
          if (table === "itineraries") {
            return {
              data: { id: "itin-1", status: "sent", client_id: null },
              error: null,
            };
          }
          if (table === "client_enquiry_responses") {
            return {
              data: { client_id: "client-1", workflow_status: "submitted" },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        single: vi.fn(async () => {
          if (op === "update" && table === "client_enquiry_responses") {
            store[table].push(payload);
            return {
              data: {
                id: "resp-1",
                form_id: "form-1",
                converted_itinerary_id: payload.converted_itinerary_id ?? "itin-1",
                workflow_status: payload.workflow_status ?? "itinerary_ready",
              },
              error: null,
            };
          }
          if (table === "itineraries") {
            return { data: { status: "sent" }, error: null };
          }
          return { data: null, error: null };
        }),
        then: (resolve: (val: any) => void) => {
          if (op === "update" || op === "insert") {
            store[table]?.push(payload);
          }
          resolve({ data: null, error: null });
        },
      };
      return chain;
    };

    mockServerFrom.mockImplementation((table: string) =>
      makeChain(table, { itineraries: serverUpdates })
    );
    mockAdminFrom.mockImplementation((table: string) => makeChain(table, adminUpdates));

    const req = new Request("http://localhost", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ converted_itinerary_id: "itin-1" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ formId: "form-1", responseId: "resp-1" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.response.workflow_status).toBe("itinerary_ready");
    expect(adminUpdates.itineraries.some((u) => u.client_id === "client-1")).toBe(true);
  });
});
