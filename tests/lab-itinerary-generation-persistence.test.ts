import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

import {
  buildComparisonPayload,
  shouldApplyLoadedPersistenceSnapshot,
} from "@/hooks/the-lab/useItineraryPersistence";
import { formSchema, type LoadedPersistenceData } from "@/types/the-lab";

function makeEmptySnapshot(): LoadedPersistenceData {
  return {
    itinerary: null,
    hotels: [],
    flights: [],
    cabs: [],
    buses: [],
    pricing: undefined,
    selectedClientId: "none",
    selectedStatus: "draft",
    tripMetadata: null,
    showTimestamps: true,
    selectedTheme: "classic",
    pdfOverrides: {},
    draftSourceItineraryId: null,
    inclusions: "",
    exclusions: "",
    termsAndConditions: "",
    cancellationPolicy: "",
    paymentMethods: "",
  };
}

function makeSampleItinerary() {
  return {
    title: "8 Days Cultural Trip to Vietnam",
    daySummaries: ["Arrive in Hanoi and explore the Old Quarter."],
    itinerary: [
      {
        day: 1,
        date: "2027-02-18",
        areaFocus: "Hanoi Arrival & Old Quarter",
        stayCity: "Hanoi",
        meals: "Breakfast at leisure; Dinner at local eatery",
        imageSearchTerm: "Hoan Kiem Lake Hanoi",
        imageLoading: true,
        timeline: [
          {
            time: "02:00 PM",
            details: "• Arrival in Hanoi\n  - Transfer to hotel",
          },
        ],
      },
    ],
  } as any;
}

describe("The Lab itinerary generation & persistence regression guards", () => {
  it("never re-applies the same loadedData reference when currentTripId or URL updates after saveNow", () => {
    const emptySnapshot = makeEmptySnapshot();

    // First pass on an unprefilled blank load could apply once
    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: emptySnapshot,
        lastAppliedLoadedData: null,
        isGenerating: false,
        hasActiveEnquiry: false,
        hasLiveItinerary: false,
      })
    ).toBe(true);

    // After saveNow creates newTripId and currentTripId updates, the stale
    // loadedData reference MUST NOT re-hydrate and wipe the new itinerary
    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: emptySnapshot,
        lastAppliedLoadedData: emptySnapshot,
        isGenerating: false,
        hasActiveEnquiry: false,
        hasLiveItinerary: true,
      })
    ).toBe(false);
  });

  it("blocks an empty persistence snapshot from wiping an active Lead enquiry or live itinerary", () => {
    const emptySnapshot = makeEmptySnapshot();

    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: emptySnapshot,
        lastAppliedLoadedData: null,
        isGenerating: false,
        hasActiveEnquiry: true,
        hasLiveItinerary: false,
      })
    ).toBe(false);

    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: emptySnapshot,
        lastAppliedLoadedData: null,
        isGenerating: false,
        hasActiveEnquiry: false,
        hasLiveItinerary: true,
      })
    ).toBe(false);
  });

  it("blocks any persistence hydration while itinerary generation is in progress", () => {
    const hydratedTrip: LoadedPersistenceData = {
      ...makeEmptySnapshot(),
      itinerary: makeSampleItinerary(),
      tripMetadata: {
        startingLocation: "Mumbai",
        destinations: "Jaipur",
        startDate: new Date("2026-12-25"),
        endDate: new Date("2026-12-30"),
      },
    };

    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: hydratedTrip,
        lastAppliedLoadedData: null,
        isGenerating: true,
        hasActiveEnquiry: false,
        hasLiveItinerary: false,
      })
    ).toBe(false);

    expect(
      shouldApplyLoadedPersistenceSnapshot({
        loadedData: hydratedTrip,
        lastAppliedLoadedData: null,
        isGenerating: false,
        hasActiveEnquiry: false,
        hasLiveItinerary: false,
      })
    ).toBe(true);
  });

  it("strips transient imageLoading flags in buildComparisonPayload while preserving itinerary days", () => {
    const payload = buildComparisonPayload({
      itinerary: makeSampleItinerary(),
      tripMetadata: {
        startingLocation: "Hyderabad",
        endingLocation: "Hyderabad",
        destinations: "Vietnam — Hanoi, Ha Long Bay",
        startDate: new Date("2027-02-18"),
        endDate: new Date("2027-02-25"),
      },
    });

    expect(payload.title).toBe("8 Days Cultural Trip to Vietnam");
    expect(payload.destinations).toBe("Vietnam — Hanoi, Ha Long Bay");
    expect(payload.itinerary_data.itinerary).toHaveLength(1);
    expect(payload.itinerary_data.itinerary[0].areaFocus).toBe("Hanoi Arrival & Old Quarter");
    expect("imageLoading" in payload.itinerary_data.itinerary[0]).toBe(false);
  });

  it("accepts whitespace-only endingLocation, null optional freetext fields, and dashes in locations", () => {
    const parsed = formSchema.safeParse({
      startingLocation: "New Delhi — IGI",
      endingLocation: "   ",
      startDate: new Date("2027-02-18"),
      endDate: new Date("2027-02-25"),
      destinations: "Vietnam — Hanoi, Ha Long Bay, Da Nang, Hoi An",
      mustInclude: null,
      avoid: null,
      daywiseDestinations: null,
      hotels: [],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.endingLocation).toBe("");
      expect(parsed.data.mustInclude).toBe("");
      expect(parsed.data.avoid).toBe("");
      expect(parsed.data.daywiseDestinations).toBe("");
    }
  });

  it("does not re-subscribe hydration effect to currentTripId in TheLab orchestrator", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/components/the-lab/index.tsx"),
      "utf8"
    );
    expect(src).toContain("shouldApplyLoadedPersistenceSnapshot");
    expect(src).toContain("lastAppliedLoadedDataRef.current = loadedData;");
    expect(src).not.toMatch(
      /shouldApplyLoadedPersistenceSnapshot[\s\S]*?\[loadedData,[^\]]*currentTripId/
    );
  });
});
