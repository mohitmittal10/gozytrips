import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { DesertTheme } from '@/components/pdf/themes/desert-theme';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import type { HotelInfo, FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';

const baseItinerary: TravelItineraryOutput = {
  tripSummary: {
    totalDays: 4,
    estimatedCost: '₹85,000',
    bestTimeToVisit: 'October – March',
  },
  itinerary: [
    {
      day: 1,
      date: '2026-10-10',
      areaFocus: 'Udaipur',
      timeline: [{ time: '10:00 AM', details: 'Arrival and lakeside walk.' }],
    },
    {
      day: 2,
      date: '2026-10-11',
      areaFocus: 'Kumbhalgarh',
      timeline: [{ time: '09:00 AM', details: 'Fort exploration.' }],
    },
    {
      day: 3,
      date: '2026-10-12',
      areaFocus: 'Jodhpur',
      timeline: [{ time: '11:00 AM', details: 'Old city tour.' }],
    },
    {
      day: 4,
      date: '2026-10-13',
      areaFocus: 'Jodhpur',
      timeline: [{ time: '02:00 PM', details: 'Departure.' }],
    },
  ],
} as any;

const baseAgent = {
  companyName: 'Saffron Routes',
  agentName: 'Aarav Mehta',
  agentPhone: '+91 98765 43210',
  agentEmail: 'aarav@saffronroutes.test',
  agentWebsite: 'saffronroutes.test',
  primaryColor: '#b48b63',
  agentBio: 'Bespoke journeys.',
} as any;

describe('DesertTheme logistics section (Stitch Desert Sandstone PDF)', () => {
  it('omits the logistics section when hotels, flights, cabs, and buses are empty', () => {
    const html = renderToStaticMarkup(
      <DesertTheme
        itinerary={baseItinerary}
        title="Rajasthan Heritage Trail"
        agent={baseAgent}
        hotels={[]}
        flights={[]}
        cabs={[]}
        buses={[]}
      />
    );

    expect(html).not.toContain('data-pdf-section="accommodations"');
    expect(html).not.toContain('Sanctuaries &amp; Stays');
    expect(html).not.toContain('Air &amp; Ground Journeys');
  });

  it('renders dynamic stays bento mosaic, flight stubs, and ground transfers without hardcoded strings', () => {
    const hotels: HotelInfo[] = [
      {
        id: 'h1',
        dayIndex: 0,
        dayIndices: [0],
        nights: 1,
        name: 'Taj Lake Palace',
        address: 'Pichola, Udaipur',
        checkIn: '14:00',
        checkOut: '12:00',
        bookingRef: 'UDR-101',
        starRating: 5,
        imageUrls: [
          'https://example.com/h1-1.jpg',
          'https://example.com/h1-2.jpg',
          'https://example.com/h1-3.jpg',
        ],
      },
      {
        id: 'h2',
        dayIndex: 1,
        dayIndices: [1],
        nights: 1,
        name: 'Kumbhalgarh Safari Camp',
        address: 'Kelwara',
        checkIn: '15:00',
        checkOut: '11:00',
        bookingRef: 'KMB-202',
        starRating: 4,
        imageUrls: [
          'https://example.com/h2-1.jpg',
          'https://example.com/h2-2.jpg',
        ],
      },
      {
        id: 'h3',
        dayIndex: 2,
        dayIndices: [2],
        nights: 1,
        name: 'RAAS Jodhpur',
        address: 'Tunvarji Ka Jhalra',
        checkIn: '14:30',
        checkOut: '11:30',
        bookingRef: 'JDH-303',
        starRating: 5,
        imageUrls: ['https://example.com/h3-1.jpg'],
      },
    ];

    const flights: FlightInfo[] = [
      {
        id: 'f1',
        dayIndex: 0,
        airline: 'IndiGo',
        flightNumber: '6E 2041',
        departure: '07:15 AM',
        arrival: '08:45 AM',
        departureAirport: 'DEL - New Delhi',
        arrivalAirport: 'UDR - Udaipur',
        terminal: 'Terminal 1',
        pnr: 'PNR-991A',
        flightType: 'direct',
      },
      {
        id: 'f2',
        dayIndex: 3,
        airline: 'Air India',
        flightNumber: 'AI 472',
        departure: '04:00 PM',
        arrival: '05:30 PM',
        departureAirport: 'JDH - Jodhpur',
        arrivalAirport: 'BOM - Mumbai',
        terminal: 'Terminal 2',
        pnr: 'PNR-992B',
        flightType: 'connecting',
        layover: '1h 15m in Mumbai',
        connectingAirline: 'Air India',
        connectingFlightNumber: 'AI 806',
        connectingDepartureAirport: 'BOM - Mumbai',
        connectingArrivalAirport: 'DEL - New Delhi',
        connectingDeparture: '06:45 PM',
        connectingArrival: '08:50 PM',
        connectingTerminal: 'Terminal 3',
        connectingPnr: 'PNR-993C',
      },
    ];

    const cabs: CabInfo[] = [
      {
        id: 'c1',
        dayIndex: 0,
        dayIndices: [0, 1],
        vehicleType: 'Toyota Innova Crysta',
        route: 'Udaipur Airport → Pichola → Kumbhalgarh',
        pickupTime: '09:00 AM',
        driverName: 'Ramesh Singh',
        driverContact: '+91 90000 11111',
        bookingRef: 'CAB-77',
      },
    ];

    const buses: BusInfo[] = [
      {
        id: 'b1',
        dayIndex: 2,
        busType: 'Volvo Luxury Coach',
        route: 'Kumbhalgarh → Jodhpur',
        reportingTime: '08:00 AM',
        departureTime: '08:30 AM',
        pnr: 'BUS-88',
      },
    ];

    const html = renderToStaticMarkup(
      <DesertTheme
        itinerary={baseItinerary}
        title="Rajasthan Heritage Trail"
        agent={baseAgent}
        hotels={hotels}
        flights={flights}
        cabs={cabs}
        buses={buses}
      />
    );

    const accommodationsSection = html.slice(
      html.indexOf('data-pdf-section="accommodations"'),
      html.indexOf('data-pdf-section="pricing"')
    );

    expect(html).toContain('data-pdf-section="accommodations"');
    expect(accommodationsSection).toContain('Travel &amp; Accommodations');
    expect(accommodationsSection).toContain('DEL ⇄ UDR');
    expect(accommodationsSection).toContain('3 Stays • 3 Nights');
    expect(accommodationsSection).toContain('2 Flights (1 Direct • 1 Connecting)');
    expect(accommodationsSection).toContain('1 Cab • 1 Coach');

    // Trip title, cover stats, agency name, and Chapter I/II labels must NOT appear in logistics section
    expect(accommodationsSection).not.toContain('Rajasthan Heritage Trail');
    expect(accommodationsSection).not.toContain('Saffron Routes');
    expect(accommodationsSection).not.toContain('4 Days / 3 Nights');
    expect(accommodationsSection).not.toContain('Day 1 – Day 4');
    expect(accommodationsSection).not.toContain('Chapter I');
    expect(accommodationsSection).not.toContain('Chapter II');

    expect(html).toContain('Sanctuaries &amp; Stays');
    expect(html).toContain('Taj Lake Palace');
    expect(html).toContain('3 Photos');
    expect(html).toContain('Kumbhalgarh Safari Camp');
    expect(html).toContain('2 Photos');
    expect(html).toContain('RAAS Jodhpur');
    expect(html).toContain('1 Photo');

    expect(html).toContain('IndiGo 6E 2041');
    expect(html).toContain('PNR-991A');
    expect(html).toContain('Layover: 1h 15m in Mumbai');
    expect(html).toContain('Air India AI 806');
    expect(html).toContain('PNR-992B / PNR-993C');

    expect(html).toContain('Toyota Innova Crysta');
    expect(html).toContain('CAB-77');
    expect(html).toContain('Volvo Luxury Coach');
    expect(html).toContain('BUS-88');

    // Ensure zero Stitch Bali mockup strings leaked into the dynamic output
    expect(html).not.toContain('Bali Island Escape');
    expect(html).not.toContain('Wayfarer');
    expect(html).not.toContain('Alaya Resort');
    expect(html).not.toContain('All Times Local');
  });

  it('handles photo-free hotels and sparse metadata cleanly', () => {
    const hotels: HotelInfo[] = [
      {
        id: 'h-nophoto',
        dayIndex: 0,
        dayIndices: [0],
        nights: 2,
        name: 'Desert Heritage Haveli',
        address: '',
        checkIn: '',
        checkOut: '',
        bookingRef: '',
        starRating: 0,
        imageUrls: [],
      },
    ];

    const html = renderToStaticMarkup(
      <DesertTheme
        itinerary={baseItinerary}
        title="Custom Trip"
        agent={baseAgent}
        hotels={hotels}
        flights={[]}
        cabs={[]}
        buses={[]}
      />
    );

    expect(html).toContain('Desert Heritage Haveli');
    expect(html).toContain('Day 1 • 2 Nights');
    expect(html).not.toContain('Check-in');
    expect(html).not.toContain('Check-out');
    expect(html).not.toContain('0 Photo');
  });
});
