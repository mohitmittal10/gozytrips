import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { PdfTemplate } from '@/components/pdf-template';
import { DEFAULT_PDF_THEME_OPTIONS } from '@/components/pdf/theme-config';
import { MagazineTheme } from '@/components/pdf/themes/magazine-theme';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import type { HotelInfo, FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';

const baliItinerary: TravelItineraryOutput = {
  tripSummary: {
    totalDays: 6,
    estimatedCost: '$10,710',
    bestTimeToVisit: 'May – September',
  },
  itinerary: [
    {
      day: 1,
      date: 'May 14, 2026',
      areaFocus: 'Ubud',
      title: 'Touchdown in Denpasar & Ubud Jungle Check-In',
      imageUrl: 'https://example.com/ubud-1.jpg',
      meals: { dinner: 'Welcome Dinner' },
      timeline: [
        { time: '11:30 AM', details: 'Arrive at Ngurah Rai International Airport (AI 2145).' },
        { time: '02:00 PM', details: 'Check in at Alaya Resort Ubud.' },
      ],
    },
    {
      day: 2,
      date: 'May 15, 2026',
      areaFocus: 'Nusa Penida',
      title: 'Nusa Penida Cliffs & Turquoise Coves',
      imageUrl: 'https://example.com/penida-1.jpg',
      meals: { breakfast: 'Included', lunch: 'Island Lunch' },
      timeline: [
        { time: '08:00 AM', details: 'Depart Sanur Harbour via Maruti Express Fast Boat.' },
      ],
    },
  ],
} as any;

const sampleAgent = {
  companyName: 'WanderLabs Travel Studio',
  agentName: 'Ananya Sharma',
  agentPhone: '+91 98204 51190',
  agentEmail: 'concierge@wanderlabs.studio',
  agentWebsite: 'www.wanderlabs.studio',
  primaryColor: '#d4533b',
  tagline: 'A calm, design-led journey through Bali.',
  bankDetails: 'Bank Name: HDFC Bank Ltd.\nAccount Number: 50200048192044\nIFSC: HDFC0000240\nUPI: wanderlabs@hdfcbank',
} as any;

describe('MagazineTheme (WanderLabs Magazine PDF)', () => {
  it('registers magazine in DEFAULT_PDF_THEME_OPTIONS', () => {
    expect(DEFAULT_PDF_THEME_OPTIONS.some((o) => o.value === 'magazine' && o.label === 'Magazine')).toBe(true);
  });

  it('renders via PdfTemplate when theme="magazine" with all magazine sections', () => {
    const hotels: HotelInfo[] = [
      {
        id: 'h1',
        dayIndex: 0,
        dayIndices: [0],
        nights: 2,
        name: 'Alaya Resort Ubud',
        address: 'Jl. Hanoman, Ubud, Bali',
        checkIn: '14:00',
        checkOut: '12:00',
        bookingRef: 'DPS-ALA-01',
        starRating: 5,
        costType: 'flat',
        flatCost: 2220,
        imageUrls: [
          'https://example.com/alaya-1.jpg',
          'https://example.com/alaya-2.jpg',
          'https://example.com/alaya-3.jpg',
        ],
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
        vehicleType: 'Toyota HiAce 6-Seater',
        route: 'DPS Airport → Ubud',
        pickupTime: '11:45 AM',
        driverName: 'Wayan Putra',
        driverContact: '+62 812 3690 4412',
        bookingRef: 'TRF-DPS-04',
        costType: 'flat',
        flatCost: 450,
      },
    ];
    const buses: BusInfo[] = [
      {
        id: 'b1',
        dayIndex: 1,
        busType: 'Maruti Express Fast Boat',
        route: 'Sanur Harbour → Toyapakeh',
        departureTime: '08:00 AM',
        reportingTime: '07:30 AM',
        pnr: 'SEA-NP-08',
        costAdult: 60,
      },
    ];

    const html = renderToStaticMarkup(
      <PdfTemplate
        itinerary={baliItinerary}
        title="6 Days Bali, Ubud & Nusa Penida Group Getaway"
        clientName="Aarav Malhotra & Group"
        agent={sampleAgent}
        theme="magazine"
        hotels={hotels}
        flights={flights}
        cabs={cabs}
        buses={buses}
        inclusions={'Return airfare\n5 nights accommodation'}
        exclusions={'Visa on Arrival\nPersonal insurance'}
        paymentMethods={'Wire / NEFT / UPI'}
        cancellationPolicy={'30+ days prior: 100% refundable'}
        termsAndConditions={'Passports must carry 6+ months validity'}
        aboutPlace={{
          title: 'Discover Bali & Nusa Penida',
          description: 'Bali unfolds in distinct chapters across Ubud and Nusa Penida.',
          highlights: ['Emerald Tegallalang rice terraces', 'Crystal Bay reef snorkeling'],
        }}
        daySummaries={['Arrival & Ubud Sanctuary', 'Nusa Penida Island Charter']}
        pricing={{
          currency: 'USD',
          adultPax: 6,
          childPax: 0,
          infantPax: 0,
          taxPercentage: 5,
          milestones: [
            { id: 'm1', name: 'Booking Deposit', dueDate: 'Upon Confirmation', percentage: 30 },
            { id: 'm2', name: 'Final Balance', dueDate: '15 Days Prior', percentage: 70 },
          ],
        }}
        baseCost={10200}
      />
    );

    expect(html).toContain('mag-wrap');
    expect(html).toContain('01 / Highlights');
    expect(html).toContain('02 / Day-by-Day Chronicle');
    expect(html).toContain('03 / Field Notes');
    expect(html).toContain('04 / Accommodations');
    expect(html).toContain('05 / Logistics &amp; Coverage');
    expect(html).toContain('06 / Financial Summary');
    expect(html).toContain('Alaya Resort Ubud');
    expect(html).toContain('Air India AI 2145');
    expect(html).toContain('Toyota HiAce 6-Seater');
    expect(html).toContain('Maruti Express Fast Boat');
    expect(html).toContain('Package Invoice');
    expect(html).toContain('Payment Schedule');
    expect(html).toContain('Bank Remittance');
    expect(html).toContain('Account No.');
    expect(html).toContain('5020 0048 1920 44');
    expect(html).toContain('HDFC0000240');
    expect(html).toContain('wanderlabs@hdfcbank');
    expect(html).not.toContain('Travel Designer');
    expect(html).not.toContain('Editorial Note');
    expect(html).toContain('mag-highlight-icon');
  });

  it('omits accommodations and transit table cleanly when logistics arrays are empty', () => {
    const html = renderToStaticMarkup(
      <MagazineTheme
        itinerary={baliItinerary}
        title="Bali Escape"
        agent={sampleAgent}
        hotels={[]}
        flights={[]}
        cabs={[]}
        buses={[]}
      />
    );

    expect(html).not.toContain('data-pdf-section="accommodations"');
    expect(html).not.toContain('Transit Schedule');
    expect(html).toContain('Two Days of Wonder');
  });

  it('strips supporting words from destinations and separates inline bank details into distinct fields', () => {
    const noisyItinerary = {
      ...baliItinerary,
      itinerary: [
        {
          day: 1,
          areaFocus: 'Arrival in Manali & Local Sightseeing',
          timeline: [{ time: '10:00 AM', details: 'Check in' }],
        },
        {
          day: 2,
          areaFocus: 'Full Day Excursion to Solang Valley',
          timeline: [{ time: '09:00 AM', details: 'Snow point' }],
        },
      ],
    } as any;

    const html = renderToStaticMarkup(
      <MagazineTheme
        itinerary={noisyItinerary}
        title="Himachal Escape"
        agent={{
          ...sampleAgent,
          bankDetails: 'Bank Name: ICICI Bank • Branch: MG Road • Account Number: 123456789012 • IFSC: ICIC0000123',
        }}
      />
    );

    const coverHtml = html.split('01 / Highlights')[0];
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
