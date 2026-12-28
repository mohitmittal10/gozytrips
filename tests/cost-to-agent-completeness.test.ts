import { describe, it, expect } from "vitest";
import {
  calcBaseCost,
  calcPricingBreakdown,
  buildInvoiceLineItems,
} from "../src/services/financial/FinancialService";
import { buildLineItems } from "../src/lib/helpers/trip-line-items";
import { filterCompleteEntriesForExport } from "../src/lib/validation/logistics-validation";

const completeHotel = {
  id: "h-complete",
  name: "Taj Palace",
  address: "New Delhi",
  checkIn: "14:00",
  checkOut: "11:00",
  nights: 2,
  costType: "flat" as const,
  flatCost: 5000,
};

const incompleteHotel = {
  id: "h-incomplete",
  name: "Draft Hotel",
  // missing address, checkIn, checkOut
  nights: 2,
  costType: "flat" as const,
  flatCost: 9000,
};

const completeFlight = {
  id: "f-complete",
  airline: "IndiGo",
  flightNumber: "6E-101",
  departure: "08:00",
  arrival: "10:30",
  departureAirport: "DEL",
  arrivalAirport: "BOM",
  costType: "per-person" as const,
  costAdult: 4000,
};

const incompleteFlight = {
  id: "f-incomplete",
  airline: "Air India",
  // missing flightNumber, departure, arrival, airports
  costType: "per-person" as const,
  costAdult: 8000,
};

const completeCab = {
  id: "c-complete",
  vehicleType: "Innova Crysta",
  route: "Airport - Hotel",
  pickupTime: "09:00",
  driverName: "Suresh",
  driverContact: "9999999999",
  costType: "flat" as const,
  flatCost: 2500,
};

const incompleteCab = {
  id: "c-incomplete",
  vehicleType: "Sedan",
  // missing route, pickupTime, driverName, driverContact
  costType: "flat" as const,
  flatCost: 3000,
};

const completeBus = {
  id: "b-complete",
  busType: "Volvo AC",
  route: "Delhi - Manali",
  reportingTime: "20:00",
  departureTime: "20:30",
  pnr: "PNR123",
  costType: "per-person" as const,
  costAdult: 1200,
};

const incompleteBus = {
  id: "b-incomplete",
  busType: "Sleeper",
  // missing route, reportingTime, departureTime, pnr
  costType: "per-person" as const,
  costAdult: 1500,
};

describe("Cost to agent completeness filtering (the-lab & itineraries)", () => {
  it("filterCompleteEntriesForExport keeps only complete hotel, flight, cab, bus entities", () => {
    expect(filterCompleteEntriesForExport([completeHotel, incompleteHotel], "hotel")).toEqual([completeHotel]);
    expect(filterCompleteEntriesForExport([completeFlight, incompleteFlight], "flight")).toEqual([completeFlight]);
    expect(filterCompleteEntriesForExport([completeCab, incompleteCab], "cab")).toEqual([completeCab]);
    expect(filterCompleteEntriesForExport([completeBus, incompleteBus], "bus")).toEqual([completeBus]);
  });

  it("calcBaseCost excludes incomplete entities in auto-calculation mode", () => {
    const base = calcBaseCost({
      itinerary: [],
      hotels: [completeHotel, incompleteHotel] as any,
      flights: [completeFlight, incompleteFlight] as any,
      cabs: [completeCab, incompleteCab] as any,
      buses: [completeBus, incompleteBus] as any,
      pricing: {
        currency: "INR",
        adultPax: 2,
        childPax: 0,
        infantPax: 0,
        markupValue: 10,
        markupType: "percentage",
        taxPercentage: 5,
        manualOptions: [],
        milestones: [],
      } as any,
    });

    // Complete hotel: 5000 * 2 nights = 10000
    // Complete flight: 4000 * 2 adults = 8000
    // Complete cab: 2500
    // Complete bus: 1200 * 2 adults = 2400
    // Total = 22900 (incomplete items ignored)
    expect(base).toBe(22900);
  });

  it("calcBaseCost and calcPricingBreakdown exclude incomplete linked manualOptions", () => {
    const breakdown = calcPricingBreakdown({
      itinerary: [],
      hotels: [completeHotel, incompleteHotel] as any,
      flights: [completeFlight, incompleteFlight] as any,
      cabs: [completeCab, incompleteCab] as any,
      buses: [completeBus, incompleteBus] as any,
      pricing: {
        currency: "INR",
        adultPax: 2,
        childPax: 0,
        infantPax: 0,
        markupValue: 10,
        markupType: "percentage",
        taxPercentage: 0,
        manualOptions: [
          {
            id: "opt-h-complete",
            name: "Taj Palace",
            amount: 5000,
            type: "total",
            category: "Hotel",
            linkedItemId: "h-complete",
          },
          {
            id: "opt-h-incomplete",
            name: "Draft Hotel",
            amount: 9000,
            type: "total",
            category: "Hotel",
            linkedItemId: "h-incomplete",
          },
          {
            id: "opt-f-incomplete",
            name: "Air India",
            amount: 8000,
            type: "per-person",
            category: "Flight",
            linkedItemId: "f-incomplete",
          },
          {
            id: "opt-c-incomplete",
            name: "Sedan",
            amount: 3000,
            type: "total",
            category: "Transport",
            linkedItemId: "c-incomplete",
          },
          {
            id: "opt-b-incomplete",
            name: "Sleeper",
            amount: 1500,
            type: "per-person",
            category: "Transport",
            linkedItemId: "b-incomplete",
          },
        ],
        milestones: [],
      } as any,
    });

    expect(breakdown.baseCost).toBe(10000);
    expect(breakdown.markupAmount).toBe(1000);
    expect(breakdown.finalTotal).toBe(11000);
  });

  it("buildInvoiceLineItems and buildLineItems exclude incomplete logistics entities", () => {
    const invoiceItems = buildInvoiceLineItems({
      hotels: [completeHotel, incompleteHotel],
      flights: [completeFlight, incompleteFlight],
      cabs: [completeCab, incompleteCab],
      buses: [completeBus, incompleteBus],
      adultPax: 2,
      childPax: 0,
      infantPax: 0,
      pricing: { markupValue: 0, markupType: "percentage", taxPercentage: 0 },
    });

    expect(invoiceItems).toHaveLength(4);
    expect(invoiceItems.map((i) => i.id)).toEqual([
      "h-complete",
      "f-complete",
      "c-complete",
      "b-complete",
    ]);

    const tripLineItems = buildLineItems({
      activeTripId: "trip-1",
      itinerary: {},
      hotels: [completeHotel, incompleteHotel],
      flights: [completeFlight, incompleteFlight],
      cabs: [completeCab, incompleteCab],
      buses: [completeBus, incompleteBus],
      paxInfo: { adult: 2, child: 0, infant: 0 },
      pricingCfg: { currency: "INR", markupValue: 0 },
    });

    // Note: completeCab has flatCost (no totalCost), so buildLineItems emits hotel, flight, bus (3 items),
    // and importantly NONE of the incomplete items.
    expect(tripLineItems.some((i) => i.title.includes("Draft Hotel"))).toBe(false);
    expect(tripLineItems.some((i) => i.title.includes("Air India"))).toBe(false);
    expect(tripLineItems.some((i) => i.title.includes("Sedan"))).toBe(false);
    expect(tripLineItems.some((i) => i.title.includes("Sleeper"))).toBe(false);
  });
});
