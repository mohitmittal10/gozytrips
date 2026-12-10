import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

import {
  buildComparisonPayload,
  shouldSkipSilentRefetch,
} from "@/hooks/the-lab/useItineraryPersistence";

describe("the-lab hotel photo persistence focus guard", () => {
  it("skips silent focus refetch while an autosave timer is pending", () => {
    expect(
      shouldSkipSilentRefetch({
        hasPendingSaveTimer: true,
        inFlightSaves: 0,
        autosaveStatus: "saved",
        currentStorePayload: "same",
        lastSavedPayload: "same",
      })
    ).toBe(true);
  });

  it("skips silent focus refetch while a save request is in flight", () => {
    expect(
      shouldSkipSilentRefetch({
        hasPendingSaveTimer: false,
        inFlightSaves: 1,
        autosaveStatus: "saving",
        currentStorePayload: "same",
        lastSavedPayload: "same",
      })
    ).toBe(true);
  });

  it("skips silent focus refetch when store has unsaved hotel photo changes", () => {
    const savedPayload = JSON.stringify(
      buildComparisonPayload({
        hotels: [{ id: "h-1", dayIndex: 0, name: "Taj", address: "Agra", checkIn: "2:00 PM", checkOut: "11:00 AM", bookingRef: "", starRating: 5 }],
      })
    );
    const localPayloadWithPhoto = JSON.stringify(
      buildComparisonPayload({
        hotels: [{
          id: "h-1",
          dayIndex: 0,
          name: "Taj",
          address: "Agra",
          checkIn: "2:00 PM",
          checkOut: "11:00 AM",
          bookingRef: "",
          starRating: 5,
          imageUrls: ["https://example.com/hotel-1.jpg"],
        }],
      })
    );

    expect(
      shouldSkipSilentRefetch({
        hasPendingSaveTimer: false,
        inFlightSaves: 0,
        autosaveStatus: "saved",
        currentStorePayload: localPayloadWithPhoto,
        lastSavedPayload: savedPayload,
      })
    ).toBe(true);
  });

  it("allows silent focus refetch only when no save is pending/in-flight and store matches last saved payload", () => {
    const payload = JSON.stringify(
      buildComparisonPayload({
        hotels: [{ id: "h-1", dayIndex: 0, name: "Taj", address: "Agra", checkIn: "2:00 PM", checkOut: "11:00 AM", bookingRef: "", starRating: 5 }],
      })
    );

    expect(
      shouldSkipSilentRefetch({
        hasPendingSaveTimer: false,
        inFlightSaves: 0,
        autosaveStatus: "saved",
        currentStorePayload: payload,
        lastSavedPayload: payload,
      })
    ).toBe(false);
  });
});
