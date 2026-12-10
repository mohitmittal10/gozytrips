import React from 'react';
(globalThis as any).React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { PdfTemplate, type PdfTheme } from '@/components/pdf-template';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';

const ALL_THEMES: PdfTheme[] = [
  'classic',
  'corporate',
  'dark',
  'desert',
  'editorial',
  'journal',
  'luxury',
  'magazine',
  'minimalist',
  'tropical',
];

const sampleItinerary: TravelItineraryOutput = {
  title: '5 Days Trip to Jaipur & Udaipur',
  daySummaries: ['Arrive in Jaipur and explore Amber Fort.'],
  itinerary: [
    {
      day: 1,
      date: '2026-12-15',
      areaFocus: 'Jaipur Heritage',
      stayCity: 'Jaipur',
      meals: 'Breakfast included',
      imageSearchTerm: 'Amber Fort Jaipur',
      timeline: [
        {
          time: '09:00 AM',
          details: '• Highlights:\n  - Guided tour of Amber Fort',
        },
      ],
    },
  ],
} as any;

const fullBankText = [
  'Bank Name: HDFC Bank',
  'Branch: Connaught Place, New Delhi',
  'Account Name: Wander Labs Pvt Ltd',
  'Account No: 50200012345678',
  'IFSC: HDFC0000123',
  'SWIFT: HDFCINBBXXX',
  'IBAN: IN99HDFC000012345678',
  'Sort Code: 20-30-40',
  'PAN: AABCW1234F',
  'UPI: wanderlabs@hdfcbank',
].join('\n');

const sampleAgencySettings = {
  brand_name: 'Wander Labs',
  gst_number: '29GGGGG1314R9Z6',
  bank_details: fullBankText,
  phone: '+91 98111 22334',
  email: 'hello@wanderlabs.test',
  website: 'https://wanderlabs.test',
};

const samplePricing = {
  currency: 'INR',
  markupType: 'percentage' as const,
  markupValue: 10,
  taxPercentage: 5,
  adultPax: 2,
  childPax: 0,
  infantPax: 0,
  milestones: [
    {
      id: 'm1',
      name: 'Booking Advance',
      dueDate: 'On Confirmation',
      percentage: 40,
      status: 'Scheduled',
    },
    {
      id: 'm2',
      name: 'Final Balance',
      dueDate: '14 Days Before Departure',
      percentage: 60,
      status: 'Scheduled',
    },
  ],
};

describe('Bank & Payment details across all 10 PDF themes', () => {
  it.each(ALL_THEMES)(
    'theme "%s" renders every required bank, tax, UPI, payment schedule, and payment method field from agency_settings.bank_details',
    (theme) => {
      const html = renderToStaticMarkup(
        <PdfTemplate
          theme={theme}
          itinerary={sampleItinerary}
          title="5 Days Trip to Jaipur & Udaipur"
          clientName="Aarav Kapoor"
          agencySettings={sampleAgencySettings}
          baseCost={50000}
          pricing={samplePricing}
          paymentMethods={'Bank Transfer (NEFT / RTGS / IMPS)\nUPI Instant Transfer'}
          cancellationPolicy="Free cancellation up to 14 days before travel."
          termsAndConditions="Rates subject to availability at confirmation."
        />
      );

      // Bank fields
      expect(html).toContain('HDFC Bank');
      expect(html).toContain('Connaught Place, New Delhi');
      expect(html).toContain('Wander Labs Pvt Ltd');
      expect(html).toContain('5020 0012 3456 78');
      expect(html).toContain('HDFC0000123');
      expect(html).toContain('HDFCINBBXXX');
      expect(html).toContain('IN99HDFC000012345678');
      expect(html).toContain('20-30-40');

      // Tax & UPI fields
      expect(html).toContain('29GGGGG1314R9Z6');
      expect(html).toContain('AABCW1234F');
      expect(html).toContain('wanderlabs@hdfcbank');

      // Payment schedule & payment methods
      const lowerHtml = html.toLowerCase();
      expect(lowerHtml).toContain('booking advance');
      expect(lowerHtml).toContain('final balance');
      expect(lowerHtml).toContain('on confirmation');
      expect(html).toContain('40%');
      expect(html).toContain('60%');
      expect(html).toContain('Bank Transfer (NEFT / RTGS / IMPS)');
      expect(html).toContain('UPI Instant Transfer');

      // No flowery "bespoke" copy
      expect(lowerHtml).not.toContain('bespoke');

      // Budget present near the start of the itinerary (cover / overview section)
      const styleEnd = html.lastIndexOf('</style>');
      const bodyHtml = styleEnd >= 0 ? html.slice(styleEnd + 8) : html;
      const bodyStart = bodyHtml.slice(0, Math.ceil(bodyHtml.length * 0.55));
      expect(bodyStart).toMatch(/57,750|57750|57,750\.00/);

      // Classic theme should NOT duplicate the Client Details card since Prepared For is already rendered
      if (theme === 'classic') {
        expect(html).toContain('Prepared For');
        expect(html).not.toContain('>Client Details<');
      }

      // Dark theme Travel & Logistics timeline uses aligned chapter dots/lines
      if (theme === 'dark') {
        expect(html).not.toContain('dt-spine');
      }
    }
  );

  it.each(ALL_THEMES)(
    'theme "%s" also supports camelCase structured agencySettings fields',
    (theme) => {
      const html = renderToStaticMarkup(
        <PdfTemplate
          theme={theme}
          itinerary={sampleItinerary}
          title="Jaipur Escape"
          agencySettings={{
            brand_name: 'Saffron Routes',
            bankName: 'ICICI Bank',
            accountName: 'Saffron Routes LLP',
            bankAccountNumber: '000405001234',
            bankIfscCode: 'ICIC0000004',
            gstNumber: '27AAACS1234A1Z5',
            upiId: 'saffron@icici',
          }}
          baseCost={40000}
          pricing={samplePricing}
          paymentMethods="UPI & Bank Wire"
        />
      );

      expect(html).toContain('ICICI Bank');
      expect(html).toContain('Saffron Routes LLP');
      expect(html).toContain('0004 0500 1234');
      expect(html).toContain('ICIC0000004');
      expect(html).toContain('27AAACS1234A1Z5');
      expect(html).toContain('saffron@icici');
      expect(html).toContain('UPI &amp; Bank Wire');
    }
  );

  it('dark theme renders aligned Travel & Logistics chapter dots/lines and rotated flight icon', () => {
    const html = renderToStaticMarkup(
      <PdfTemplate
        theme="dark"
        itinerary={sampleItinerary}
        title="Jaipur Escape"
        agencySettings={sampleAgencySettings}
        baseCost={50000}
        pricing={samplePricing}
        hotels={[
          {
            id: 'h1',
            name: 'Rambagh Palace',
            dayIndex: 0,
            dayIndices: [0],
            nights: 1,
            starRating: 5,
            checkIn: '02:00 PM',
            checkOut: '11:00 AM',
            address: 'Jaipur',
            costAdult: 10000,
          },
        ]}
        flights={[
          {
            id: 'f1',
            dayIndex: 0,
            airline: 'IndiGo',
            flightNumber: '6E 204',
            departureAirport: 'DEL',
            arrivalAirport: 'JAI',
            departure: '07:00 AM',
            arrival: '08:00 AM',
            flightType: 'direct',
            costAdult: 5000,
          },
        ]}
        cabs={[
          {
            id: 'c1',
            dayIndex: 0,
            vehicleType: 'Sedan',
            route: 'JAI Airport to Rambagh Palace',
            pickupTime: '08:30 AM',
            driverName: 'Rajesh Kumar',
            driverContact: '+91 98290 11223',
            totalCost: 1500,
          },
        ]}
      />
    );

    const styleEnd = html.lastIndexOf('</style>');
    const bodyHtml = styleEnd >= 0 ? html.slice(styleEnd + 8) : html;
    expect(bodyHtml).toContain('dt-chapter-dot');
    expect(html).not.toContain('dt-spine');
    expect(bodyHtml).not.toContain('dt-chapter-line');
    expect(bodyHtml).toContain('rotate(90deg)');
  });
});
