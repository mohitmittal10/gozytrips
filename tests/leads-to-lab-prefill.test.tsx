import React from "react";
(globalThis as any).React = React;
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useForm, FormProvider } from "react-hook-form";

// Mock Supabase & UI dependencies before importing route handlers / components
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

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: { id: "agent-1", email: "agent@example.com" },
    agencySettings: {
      default_currency: "INR",
      default_markup_type: "percentage",
      default_markup_value: 15,
      default_tax_percentage: 5,
      default_meal_plan: "CP",
    },
  }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/ui/popover", () => ({
  Popover: ({ children }: any) => React.createElement("div", null, children),
  PopoverTrigger: ({ children }: any) => React.createElement("div", null, children),
  PopoverContent: ({ children }: any) => React.createElement("div", null, children),
}));

vi.mock("@/components/ui/select", () => ({
  Select: ({ children }: any) => React.createElement("div", null, children),
  SelectTrigger: ({ children, ...props }: any) =>
    React.createElement("button", { type: "button", ...props }, children),
  SelectValue: ({ placeholder }: any) =>
    React.createElement("span", null, placeholder || ""),
  SelectContent: ({ children }: any) => React.createElement("div", null, children),
  SelectItem: ({ value, children }: any) =>
    React.createElement("div", { "data-value": value }, children),
}));

vi.mock("@/components/ui/switch", () => ({
  Switch: ({ checked }: any) =>
    React.createElement("input", { type: "checkbox", readOnly: true, checked: Boolean(checked) }),
}));

import {
  buildEnquiryInitialPricing,
  buildEnquiryPrefillContext,
  getLabStepStatuses,
  mapEnquiryResponseToLabForm,
  parseEnquiryDate,
  resolveInitialLabTab,
} from "@/lib/the-lab/enquiry-prefill";
import { theLabSteps, REVIEW_STEP_INDEX } from "@/constants/the-lab";
import TheLabForm from "@/components/the-lab/TheLabForm";
import type { ClientEnquiryResponse } from "@/types/enquiry";
import type { TheLabFormValues } from "@/types/the-lab";

function makeChain(result: any) {
  const chain: any = {
    select: vi.fn(() => chain),
    update: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => result),
    single: vi.fn(async () => result),
    then: (resolve: (val: any) => void) => resolve(result),
  };
  return chain;
}

const sampleEnquiry: ClientEnquiryResponse = {
  id: "resp-123",
  form_id: "form-456",
  client_user_id: null,
  client_id: "client-789",
  client_email: "rahul@example.com",
  client_name: "Rahul Sharma",
  status: "pending",
  starting_location: "Mumbai",
  destinations: "Paris, Lucerne",
  ending_location: "Mumbai",
  start_date: "2027-04-10",
  end_date: "2027-04-16",
  adult_pax: 3,
  child_pax: 1,
  infant_pax: 0,
  trip_type: "cultural",
  travel_methods: ["Flight", "Train"],
  must_include: "Louvre Museum",
  avoid: "Early morning departures",
  leisure_time: true,
  leisure_day: 4,
  travel_time_preference: "prefer_morning_travel",
  meal_plan: "MAP",
  budget: 450000,
  currency: "INR",
  special_requests: "Vegetarian meals preferred",
  raw_payload: null,
  submitted_at: "2026-12-10T10:00:00.000Z",
  viewed_at: null,
  converted_at: null,
  converted_itinerary_id: null,
};

function LabFormHarness({
  initialValues,
  currentStep,
  enquiryContext,
}: {
  initialValues: Partial<TheLabFormValues>;
  currentStep: number;
  enquiryContext?: ReturnType<typeof buildEnquiryPrefillContext> | null;
}) {
  const form = useForm<TheLabFormValues>({
    defaultValues: initialValues as any,
  });
  return (
    <FormProvider {...form}>
      <TheLabForm
        form={form}
        currentStep={currentStep}
        setCurrentStep={vi.fn()}
        onNext={vi.fn()}
        onSubmit={vi.fn()}
        isGenerating={false}
        enquiryContext={enquiryContext}
      />
    </FormProvider>
  );
}

describe("Leads -> Generate in The Lab prefill & review flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses YYYY-MM-DD dates in local calendar time without shifting days", () => {
    const d = parseEnquiryDate("2027-04-10");
    expect(d).toBeInstanceOf(Date);
    expect(d?.getFullYear()).toBe(2027);
    expect(d?.getMonth()).toBe(3); // April (0-indexed)
    expect(d?.getDate()).toBe(10);
  });

  it("maps enquiry response fields, combines special_requests into mustInclude, and preserves pax/currency", () => {
    const mapped = mapEnquiryResponseToLabForm(sampleEnquiry, "CP");
    expect(mapped.startingLocation).toBe("Mumbai");
    expect(mapped.destinations).toBe("Paris, Lucerne");
    expect(mapped.endingLocation).toBe("Mumbai");
    expect(mapped.tripType).toBe("cultural");
    expect(mapped.mealPlan).toBe("MAP");
    expect(mapped.travelMethods).toEqual(["Flight", "Train"]);
    expect(mapped.mustInclude).toContain("Louvre Museum");
    expect(mapped.mustInclude).toContain("Vegetarian meals preferred");
    expect(mapped.avoid).toBe("Early morning departures");
    expect(mapped.leisureTime).toBe(true);
    expect(mapped.leisureDay).toBe(4);
    expect(mapped.travelTimePreference).toBe("prefer_morning_travel");

    const pricing = buildEnquiryInitialPricing(sampleEnquiry, {
      default_currency: "USD",
      default_markup_value: 20,
    });
    expect(pricing.currency).toBe("INR");
    expect(pricing.adultPax).toBe(3);
    expect(pricing.childPax).toBe(1);
    expect(pricing.infantPax).toBe(0);
    expect(pricing.markupValue).toBe(20);
  });

  it("always opens on 'new' tab for ?enquiry= even when localStorage had another tab stored", () => {
    expect(
      resolveInitialLabTab({
        urlTab: null,
        hasEnquiry: true,
        hasItinerary: false,
        storedTab: "itinerary",
      })
    ).toBe("new");

    expect(
      resolveInitialLabTab({
        urlTab: null,
        hasEnquiry: false,
        hasItinerary: true,
        storedTab: "new",
      })
    ).toBe("itinerary");
  });

  it("computes section statuses cleanly for top navigation badges", () => {
    const mapped = mapEnquiryResponseToLabForm(sampleEnquiry);
    const okStatuses = getLabStepStatuses(mapped);
    expect(okStatuses.destinations).toBe("complete");
    expect(okStatuses.dates).toBe("complete");
    expect(okStatuses.preferences).toBe("complete");
    expect(okStatuses.review).toBe("complete");
    expect(okStatuses.daywise).toBe("optional");
    expect(okStatuses.stays).toBe("optional");

    const incompleteStatuses = getLabStepStatuses({ startingLocation: "Mumbai", destinations: "" });
    expect(incompleteStatuses.destinations).toBe("incomplete");
    expect(incompleteStatuses.dates).toBe("incomplete");
    expect(incompleteStatuses.review).toBe("incomplete");
  });

  it("renders top section navigation with all 6 labeled sections unlocked and prefilled values on step 0", () => {
    const mapped = mapEnquiryResponseToLabForm(sampleEnquiry);
    const ctx = buildEnquiryPrefillContext(sampleEnquiry);

    const html = renderToStaticMarkup(
      <LabFormHarness initialValues={mapped} currentStep={0} enquiryContext={ctx} />
    );

    expect(html).toContain('aria-label="Itinerary form sections"');
    for (const step of theLabSteps) {
      expect(html).toContain(step.label.replace(/&/g, "&amp;"));
      expect(html).toContain(`data-step-key="${step.key}"`);
    }
    expect(html).toContain('value="Mumbai"');
    expect(html).toContain('value="Paris, Lucerne"');
    expect(html).toContain("Skip to Review &amp; Confirm");
    // No disabled HTML attribute on any section button when prefilled from enquiry
    const navMatch = html.match(/<nav aria-label="Itinerary form sections"[\s\S]*?<\/nav>/);
    expect(navMatch).toBeTruthy();
    expect(navMatch?.[0]).not.toMatch(/<button[^>]*\sdisabled(?:=|\s|>)/);
  });

  it("prefill route returns enquiry response and formTitle for owning agent", async () => {
    const { GET } = await import("@/app/api/enquiry-responses/[responseId]/prefill/route");
    mockGetUser.mockResolvedValue({ data: { user: { id: "agent-1" } }, error: null });

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_responses") {
        return makeChain({
          data: {
            ...sampleEnquiry,
            client_enquiry_forms: { user_id: "agent-1", title: "Summer Europe" },
          },
          error: null,
        });
      }
      return makeChain({ data: null, error: null });
    });

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ responseId: "resp-123" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.response.id).toBe("resp-123");
    expect(json.response.client_enquiry_forms).toBeUndefined();
    expect(json.formTitle).toBe("Summer Europe");
  });

  it("renders full Review & Confirm step with edit links, lead context, and confirm button", () => {
    const mapped = mapEnquiryResponseToLabForm(sampleEnquiry);
    const ctx = buildEnquiryPrefillContext(sampleEnquiry);

    const html = renderToStaticMarkup(
      <LabFormHarness
        initialValues={mapped}
        currentStep={REVIEW_STEP_INDEX}
        enquiryContext={ctx}
      />
    );

    expect(html).toContain("Lead Enquiry Context");
    expect(html).toContain("Rahul Sharma");
    expect(html).toContain("rahul@example.com");
    expect(html).toContain("4 Pax (3A · 1C)");
    expect(html).toContain("4,50,000");
    expect(html).toContain("7 Days / 6 Nights");
    expect(html).toContain("Breakfast &amp; Dinner (MAP)");
    expect(html).toContain("Confirm &amp; Generate Itinerary");
  });

  it("convert route marks pending lead as viewed and returns /the-lab?enquiry= without premature conversion", async () => {
    const { POST } = await import(
      "@/app/api/enquiry-forms/[formId]/responses/[responseId]/convert/route"
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: "agent-1" } }, error: null });

    const updateSpy = vi.fn(() => makeChain({ data: null, error: null }));

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeChain({ data: { id: "form-456" }, error: null });
      }
      if (table === "client_enquiry_responses") {
        return makeChain({
          data: {
            id: "resp-123",
            status: "pending",
            viewed_at: null,
            converted_itinerary_id: null,
          },
          error: null,
        });
      }
      return makeChain({ data: null, error: null });
    });

    mockAdminFrom.mockImplementation(() => ({
      update: updateSpy,
    }));

    const res = await POST(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ formId: "form-456", responseId: "resp-123" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.redirect_url).toBe("/the-lab?enquiry=resp-123");
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: "viewed" })
    );
  });

  it("convert route redirects to existing itineraryId if already converted", async () => {
    const { POST } = await import(
      "@/app/api/enquiry-forms/[formId]/responses/[responseId]/convert/route"
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: "agent-1" } }, error: null });

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "client_enquiry_forms") {
        return makeChain({ data: { id: "form-456" }, error: null });
      }
      if (table === "client_enquiry_responses") {
        return makeChain({
          data: {
            id: "resp-123",
            status: "converted",
            viewed_at: "2026-12-10T11:00:00Z",
            converted_itinerary_id: "itin-999",
          },
          error: null,
        });
      }
      return makeChain({ data: null, error: null });
    });

    const res = await POST(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ formId: "form-456", responseId: "resp-123" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.redirect_url).toBe("/the-lab?itineraryId=itin-999");
    expect(mockAdminFrom).not.toHaveBeenCalled();
  });

  it("enforces central Material icons without lucide-react or native type=date inputs in modified files", () => {
    const filesToCheck = [
      "src/components/the-lab/TheLabForm.tsx",
      "src/components/the-lab/TheLabTabContent.tsx",
      "src/components/the-lab/index.tsx",
      "src/components/leads/EnquiryDetailWorkspace.tsx",
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(content).not.toContain('from "lucide-react"');
      expect(content).not.toContain("from 'lucide-react'");
      expect(content).not.toContain('type="date"');
    }
  });
});
