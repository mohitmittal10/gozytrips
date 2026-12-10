import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { PdfTemplate } from '@/components/pdf-template';
import { DEFAULT_PDF_THEME_OPTIONS } from '@/components/pdf/theme-config';
import { JournalTheme } from '@/components/pdf/themes/journal-theme';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import type { HotelInfo, FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';

const baliItinerary: TravelItineraryOutput = {
  tripSummary: {
    totalDays: 3,
    estimatedCost: '$4,200',
    bestTimeToVisit: 'May – September',
  },
  itinerary: [
    {
      day: 1,
      date: 'May 14, 2026',
      areaFocus: 'Ubud',
      title: 'Touchdown & Ubud',
      imageUrl: 'https://example.com/ubud.jpg',
      meals: { dinner: 'Welcome Dinner' },
      timeline: [{ time: '11:30 AM', details: 'Land at Denpasar and check into Alaya Resort Ubud.' }],
    },
    {
      day: 2,
      date: 'May 15, 2026',
      areaFocus: 'Nusa Penida',
      title: 'Nusa Penida Cliffs',
      imageUrl: 'https://example.com/penida.jpg',
      meals: { breakfast: 'Included', lunch: 'Included' },
      timeline: [{ time: '08:00 AM', details: 'Fast boat to Kelingking T-Rex headland.' }],
    },
    {
      day: 3,
      date: 'May 16, 2026',
      areaFocus: 'Seminyak',
      title: 'Brunch & Fly',
      meals: { breakfast: 'Included' },
      timeline: [{ time: '01:00 PM', details: 'Seminyak beach swim & AI 2146 departure.' }],
    },
  ],
} as any;

const sampleAgent = {
  companyName: 'WanderLabs Travel Studio',
  agentName: 'Ananya Sharma',
  agentPhone: '+91 98204 51190',
  agentEmail: 'concierge@wanderlabs.studio',
  agentWebsite: 'wanderlabs.studio',
  primaryColor: '#c83e37',
  tagline: 'Our handmade trip keepsake.',
  bankDetails: 'Bank Name: HDFC Bank\nAccount Number: 50200048192011\nIFSC: HDFC0000240\nUPI: wanderlabs@hdfcbank',
} as any;

describe('JournalTheme (Travel Journal PDF)', () => {
  it('registers journal in DEFAULT_PDF_THEME_OPTIONS', () => {
    expect(DEFAULT_PDF_THEME_OPTIONS.some((o) => o.value === 'journal' && o.label === 'Travel Journal')).toBe(true);
  });

  it('renders all Travel Journal sections via PdfTemplate when theme="journal"', () => {
    const hotels: HotelInfo[] = [
      {
        id: 'h1',
        dayIndex: 0,
        dayIndices: [0],
        nights: 2,
        name: 'Alaya Resort Ubud',
        address: 'Jl. Hanoman, Ubud',
        checkIn: '14:00',
        checkOut: '12:00',
        bookingRef: 'DPS-ALA-01',
        starRating: 5,
        costType: 'flat',
        flatCost: 1400,
        imageUrls: ['https://example.com/alaya.jpg'],
      },
    ];
    const flights: FlightInfo[] = [
      {
        id: 'f1',
        dayIndex: 0,
        airline: 'Air India',
        flightNumber: 'AI 2145',
        departureAirport: 'DEL',
        arrivalAirport: 'DPS',
        departure: '01:15 AM',
        arrival: '11:30 AM',
        terminal: '3',
        pnr: 'DRAFT-DPS1',
        flightType: 'direct',
        costAdult: 520,
      },
    ];
    const cabs: CabInfo[] = [
      {
        id: 'c1',
        dayIndex: 0,
        vehicleType: 'Toyota HiAce',
        route: 'DPS → Ubud',
        pickupTime: '11:45 AM',
        driverName: 'Wayan Putra',
        driverContact: '+62 812 3690 4412',
        bookingRef: 'TRF-04',
        costType: 'flat',
        flatCost: 220,
      },
    ];
    const buses: BusInfo[] = [
      {
        id: 'b1',
        dayIndex: 1,
        busType: 'Maruti Fast Boat',
        route: 'Sanur → Toyapakeh',
        departureTime: '08:00 AM',
        reportingTime: '07:30 AM',
        pnr: 'SEA-08',
        costAdult: 55,
      },
    ];

    const html = renderToStaticMarkup(
      <PdfTemplate
        itinerary={baliItinerary}
        title="6 Days Bali, Ubud & Nusa Penida Group Getaway"
        clientName="Aarav Malhotra & Group"
        agent={sampleAgent}
        theme="journal"
        hotels={hotels}
        flights={flights}
        cabs={cabs}
        buses={buses}
        inclusions={'5 nights at 5-star boutique resorts\nReturn economy flights'}
        exclusions={'Indonesia e-VOA visa fee\nTravel insurance'}
        paymentMethods={'Wire transfer (NEFT/RTGS/SWIFT)'}
        cancellationPolicy={'45+ days prior: 100% refundable'}
        termsAndConditions={'Passports must hold 6+ months validity'}
        aboutPlace={{
          title: 'Discover Bali & Nusa Penida',
          description: 'Misty Ubud terraces and turquoise Nusa Penida coves.',
          highlights: ['Tegallalang rice terraces', 'Crystal Bay snorkel'],
        }}
        daySummaries={['DPS landing & Alaya check-in', 'Nusa Penida boat', 'Brunch & fly']}
        pricing={{
          currency: 'USD',
          adultPax: 6,
          childPax: 0,
          infantPax: 0,
          taxPercentage: 5,
          milestones: [
            { id: 'm1', name: 'Deposit', dueDate: 'Upon Confirmation', percentage: 30 },
            { id: 'm2', name: 'Final', dueDate: '15 Days Prior', percentage: 70 },
          ],
        }}
        baseCost={4000}
      />
    );

    expect(html).toContain('journal-wrap');
    expect(html).toContain('TRIP SUMMARY');
    expect(html).toContain('Day-by-Day Itinerary');
    expect(html).toContain('Flights &amp; Transfers');
    expect(html).toContain('Accommodations');
    expect(html).toContain('Alaya Resort Ubud');
    expect(html).toContain('DEL ➔ DPS');
    expect(html).toContain('Inclusions &amp; Exclusions');
    expect(html).toContain('Package Invoice &amp; Payment Schedule');
    expect(html).toContain('Payment Milestones');
    expect(html).toContain('Bank Remittance');
    expect(html).toContain('Account No.');
    expect(html).toContain('5020 0048 1920 11');
    expect(html).toContain('HDFC0000240');
    expect(html).toContain('wanderlabs@hdfcbank');
    expect(html).not.toContain('Travel Designer');
    expect(html).not.toContain('Polaroid Trail');
    expect(html).not.toContain('Island Transit');
    expect(html).not.toContain('Pasted Hotel Postcards');
    expect(html).not.toContain('Notebook Ledger');
    expect(html).not.toContain('Field Journal');
    expect(html).not.toContain('Designed in The Lab');
  });

  it('omits transit and accommodations sections when logistics arrays are empty', () => {
    const html = renderToStaticMarkup(
      <JournalTheme
        itinerary={baliItinerary}
        title="Bali Itinerary"
        agent={sampleAgent}
        hotels={[]}
        flights={[]}
        cabs={[]}
        buses={[]}
      />
    );

    expect(html).not.toContain('data-pdf-section="logistics"');
    expect(html).not.toContain('data-pdf-section="accommodations"');
    expect(html).toContain('Day-by-Day Itinerary');
  });

  it('extracts clean destination names and renders separate labeled bank rows', () => {
    const noisyItinerary = {
      ...baliItinerary,
      itinerary: [
        {
          day: 1,
          areaFocus: 'Arrival in Manali & Local Sightseeing',
          timeline: [{ time: '10:00 AM', details: 'Hotel check-in' }],
        },
        {
          day: 2,
          areaFocus: 'Full Day Excursion to Solang Valley',
          timeline: [{ time: '09:00 AM', details: 'Snow activities' }],
        },
      ],
    } as any;

    const html = renderToStaticMarkup(
      <JournalTheme
        itinerary={noisyItinerary}
        title="Himachal Trip"
        agent={{
          ...sampleAgent,
          bankDetails: 'Bank Name: ICICI Bank • Branch: MG Road • Account Number: 123456789012 • IFSC: ICIC0000123',
        }}
      />
    );

    const coverHtml = html.split('data-pdf-section="about"')[0];
    expect(coverHtml).toContain('>Manali<');
    expect(coverHtml).toContain('>Solang Valley<');
    expect(coverHtml).not.toContain('Arrival in Manali');
    expect(coverHtml).not.toContain('Full Day Excursion');
    expect(html).toContain('ICICI Bank');
    expect(html).toContain('MG Road');
    expect(html).toContain('1234 5678 9012');
    expect(html).toContain('ICIC0000123');
  });
});
