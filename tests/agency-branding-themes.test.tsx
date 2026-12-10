import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { PdfTemplate } from '@/components/pdf-template';
import { DEFAULT_PDF_THEME_OPTIONS, type PdfTheme } from '@/components/pdf/theme-config';
import {
  getAgencyBrandStyle,
  getAgencyInitials,
  getContrastTextColor,
} from '@/components/pdf/agency-brand';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';

const sampleItinerary: TravelItineraryOutput = {
  tripSummary: {
    totalDays: 2,
    estimatedCost: '$2,500',
    bestTimeToVisit: 'All year',
  },
  itinerary: [
    {
      day: 1,
      date: 'May 14, 2026',
      areaFocus: 'Ubud',
      title: 'Arrival & Wellness',
      imageUrl: 'https://example.com/ubud-cover.jpg',
      timeline: [{ time: '10:00 AM', details: 'Private airport transfer and resort check-in.' }],
    },
    {
      day: 2,
      date: 'May 15, 2026',
      areaFocus: 'Seminyak',
      title: 'Coastal Sunset',
      imageUrl: 'https://example.com/seminyak.jpg',
      timeline: [{ time: '04:00 PM', details: 'Beachfront sunset dinner.' }],
    },
  ],
} as any;

const brandedAgent = {
  companyName: 'Aurelia Voyages',
  agentName: 'Meera Kapoor',
  agentPhone: '+91 98765 43210',
  agentEmail: 'hello@aureliavoyages.com',
  agentWebsite: 'aureliavoyages.com',
  primaryColor: '#0f766e',
  tagline: 'Bespoke Journeys Crafted With Care',
  logoUrl: 'https://example.com/agency-logo.png',
};

const monogramOnlyAgent = {
  ...brandedAgent,
  logoUrl: '',
};

const allThemes: PdfTheme[] = DEFAULT_PDF_THEME_OPTIONS.map((t) => t.value);

describe('Agency branding helpers', () => {
  it('computes contrasting text color for light and dark primary colors', () => {
    expect(getContrastTextColor('#ffffff')).toBe('#0f172a');
    expect(getContrastTextColor('#fde047')).toBe('#0f172a');
    expect(getContrastTextColor('#0f172a')).toBe('#ffffff');
    expect(getContrastTextColor('#1e3c72')).toBe('#ffffff');
  });

  it('extracts 2-letter agency initials cleanly', () => {
    expect(getAgencyInitials('Aurelia Voyages')).toBe('AV');
    expect(getAgencyInitials('GozyTrips')).toBe('GO');
    expect(getAgencyInitials('')).toBe('TA');
  });

  it('provides opaque light & dark plaque palettes for every registered theme', () => {
    for (const theme of allThemes) {
      const style = getAgencyBrandStyle(theme, '#2563eb');
      expect(style.light.background).toBeTruthy();
      expect(style.dark.background).toBeTruthy();
      expect(style.light.border).toBeTruthy();
      expect(style.dark.border).toBeTruthy();
      expect(style.light.boxShadow).toBeTruthy();
      expect(style.dark.boxShadow).toBeTruthy();
    }
  });
});

describe('Agency branding across all 10 itinerary formats', () => {
  it.each(allThemes)('renders logo plaque in cover and footer for "%s" theme', (theme) => {
    const html = renderToStaticMarkup(
      <PdfTemplate
        itinerary={sampleItinerary}
        title="Bali Escape"
        clientName="Rohan Verma"
        agent={brandedAgent}
        theme={theme}
      />
    );

    const logoMatches = html.match(/https:\/\/example\.com\/agency-logo\.png/g) || [];
    // Expect logo plaque in both cover/header and footer (at least 2 occurrences)
    expect(logoMatches.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('Aurelia Voyages');
    // Verify image element uses filter:none so hero brightness filters never dim the logo
    expect(html).toContain('filter:none');
  });

  it.each(allThemes)('renders monogram crest fallback when logoUrl is absent for "%s" theme', (theme) => {
    const html = renderToStaticMarkup(
      <PdfTemplate
        itinerary={sampleItinerary}
        title="Bali Escape"
        clientName="Rohan Verma"
        agent={monogramOnlyAgent}
        theme={theme}
      />
    );

    expect(html).not.toContain('https://example.com/agency-logo.png');
    expect(html).toContain('Aurelia Voyages');
    // Monogram initials "AV" should appear in the fallback plaques
    expect(html).toContain('>AV<');
  });
});
