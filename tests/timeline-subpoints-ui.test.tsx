import React from 'react';
(globalThis as any).React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import {
  parseTimelineDetails,
  parseInlineBold,
  decodeHtmlEntities,
  countCollapsibleItems,
} from '@/lib/utils/timeline-details';
import { cleanHtmlToBulletText } from '@/lib/sanitize-itinerary-html';

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ agencySettings: null }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('@/ai/flows/generate-travel-itinerary', () => ({
  regenerateItineraryDay: vi.fn(),
}));

vi.mock('@/ai/flows/fetch-itinerary-images', () => ({
  fetchVerifiedItineraryStopImages: vi.fn(),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: any) => React.createElement('div', null, children),
  DialogContent: ({ children }: any) => React.createElement('div', null, children),
  DialogHeader: ({ children }: any) => React.createElement('div', null, children),
  DialogTitle: ({ children }: any) => React.createElement('div', null, children),
  DialogDescription: ({ children }: any) => React.createElement('div', null, children),
  DialogFooter: ({ children }: any) => React.createElement('div', null, children),
}));

vi.mock('@/components/itinerary/PhotoSelectDialog', () => ({
  PhotoSelectDialog: () => null,
}));

import ItineraryTimeline, { TimelineStepDetails } from '@/components/itinerary-timeline';

describe('decodeHtmlEntities & cleanHtmlToBulletText', () => {
  it('decodes &amp, &amp;, double-encoded &amp;amp;, and common entities without corrupting words', () => {
    expect(decodeHtmlEntities('Sights &amp; Exploration')).toBe('Sights & Exploration');
    expect(decodeHtmlEntities('Food &amp Dining')).toBe('Food & Dining');
    expect(decodeHtmlEntities('Meet &amp;amp; greet')).toBe('Meet & greet');
    expect(decodeHtmlEntities('It&rsquo;s 09:00&nbsp;AM &ndash; 11:00 AM')).toBe("It's 09:00 AM – 11:00 AM");
    expect(decodeHtmlEntities('Check &ampersand unit')).toBe('Check &ampersand unit');
  });

  it('decodes entities in plain text and preserves subpoints in cleanHtmlToBulletText', () => {
    expect(cleanHtmlToBulletText('Highlights &amp; Experience')).toBe('Highlights & Experience');
    expect(cleanHtmlToBulletText('<div>• Sights &amp; Culture</div><div>- Visit Fort</div>')).toBe(
      '• Sights & Culture\n  - Visit Fort'
    );
  });
});

describe('parseTimelineDetails', () => {
  it('groups AI-generated section headings with their indented subpoints', () => {
    const input = [
      '• Sights & Exploration:',
      '  - Walk through the grand courtyards of Amber Fort',
      '  - Climb to the upper ramparts for sweeping vistas',
      '• Insider Advice:',
      '  - Arrive by 09:30 AM to avoid midday heat',
      '  - (Note: Confirm Ganga Aarti timing locally)',
    ].join('\n');

    const blocks = parseTimelineDetails(input);
    expect(blocks).toEqual([
      {
        type: 'group',
        heading: 'Sights & Exploration',
        text: '',
        subpoints: [
          'Walk through the grand courtyards of Amber Fort',
          'Climb to the upper ramparts for sweeping vistas',
        ],
      },
      {
        type: 'group',
        heading: 'Insider Advice',
        text: '',
        subpoints: [
          'Arrive by 09:30 AM to avoid midday heat',
          '(Note: Confirm Ganga Aarti timing locally)',
        ],
      },
    ]);
    expect(countCollapsibleItems(blocks)).toBe(4);
  });

  it('splits single-line continuous bullets and subpoints onto individual subpoint entries', () => {
    const singleLine =
      '• Highlights &amp; Experience: - Walk through the 2.5-hour fort courtyard (09:00 AM - 11:30 AM) - Climb to the upper ramparts • Insider Advice: - Arrive early - Wear walking shoes';

    const blocks = parseTimelineDetails(singleLine);
    expect(blocks).toEqual([
      {
        type: 'group',
        heading: 'Highlights & Experience',
        text: '',
        subpoints: [
          'Walk through the 2.5-hour fort courtyard (09:00 AM - 11:30 AM)',
          'Climb to the upper ramparts',
        ],
      },
      {
        type: 'group',
        heading: 'Insider Advice',
        text: '',
        subpoints: ['Arrive early', 'Wear walking shoes'],
      },
    ]);
  });

  it('handles bullet with inline text plus subpoints and preserves URLs', () => {
    const input = [
      '• Priority timed entry to the Louvre Museum',
      '- Guided 2.5-hour highlights tour covering https://example.com/louvre',
    ].join('\n');

    const blocks = parseTimelineDetails(input);
    expect(blocks).toEqual([
      {
        type: 'group',
        heading: undefined,
        text: 'Priority timed entry to the Louvre Museum',
        subpoints: ['Guided 2.5-hour highlights tour covering https://example.com/louvre'],
      },
    ]);
  });

  it('strips duplicate leading timestamps and parses inline bold spans', () => {
    const blocks = parseTimelineDetails('• 09:30 AM: **Amber Fort** exploration\n  - Visit **Sheesh Mahal**');
    expect(blocks).toEqual([
      {
        type: 'group',
        heading: undefined,
        text: '**Amber Fort** exploration',
        subpoints: ['Visit **Sheesh Mahal**'],
      },
    ]);

    expect(parseInlineBold('Visit **Sheesh Mahal** today')).toEqual([
      { text: 'Visit ', bold: false },
      { text: 'Sheesh Mahal', bold: true },
      { text: ' today', bold: false },
    ]);
  });
});

describe('TimelineStepDetails & ItineraryTimeline UI', () => {
  it('renders structured subpoints one per line, nested border guide, bold text, and Note callouts', () => {
    const html = renderToStaticMarkup(
      <TimelineStepDetails
        details={[
          '• Highlights &amp; Experience:',
          '  - Explore **Sheesh Mahal** mirror halls',
          '  - (Note: Photography fees apply inside)',
        ].join('\n')}
      />
    );

    expect(html).not.toContain('&amp;amp;');
    expect(html).toContain('Highlights &amp; Experience');
    expect(html).toContain('<strong');
    expect(html).toContain('Sheesh Mahal');
    expect(html).not.toContain('border-l-2');
    expect(html).not.toContain('shadow-[0_0_6px');
    expect(html).toContain('<ul');
    expect(html.match(/<li\b/g)?.length).toBe(2);
    expect(html).toContain('Note:');
    expect(html).toContain('Photography fees apply inside');
  });

  it('hides subpoints when showSubpoints is false while preserving primary headings', () => {
    const html = renderToStaticMarkup(
      <TimelineStepDetails
        showSubpoints={false}
        details={[
          '• Highlights & Experience:',
          '  - Explore Sheesh Mahal mirror halls',
          '  - Climb upper ramparts',
        ].join('\n')}
      />
    );

    expect(html).toContain('Highlights &amp; Experience');
    expect(html).not.toContain('Explore Sheesh Mahal mirror halls');
    expect(html).not.toContain('<ul');
  });

  it('renders timeline timestamps, global & per-card subpoint toggles, and decoded entities', () => {
    const html = renderToStaticMarkup(
      <ItineraryTimeline
        showTimestamps={true}
        itinerary={[
          {
            day: 1,
            date: '2026-12-10',
            areaFocus: 'Amber Fort &amp; Old City',
            stayCity: 'Jaipur',
            meals: 'Breakfast &amp Dinner included',
            imageSearchTerm: 'Amber Fort Jaipur',
            timeline: [
              {
                time: '09:00 AM',
                details: '• Sights &amp; Exploration:\n  - Tour Amber Fort\n  - Walk Maota Lake',
              },
              {
                time: '01:00 PM',
                details: '• Recommended Dining:\n  - Lunch at 1135 AD',
              },
            ],
          },
        ]}
      />
    );

    expect(html).not.toContain('&amp;amp;');
    expect(html).toContain('09:00 AM');
    expect(html).toContain('01:00 PM');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('#01');
    expect(html).toContain('#02');
    expect(html).toContain('Hide All Subpoints');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('Tour Amber Fort');
    expect(html).toContain('Walk Maota Lake');
  });

  it('hides timestamps when showTimestamps is false while preserving subpoints and toggles', () => {
    const html = renderToStaticMarkup(
      <ItineraryTimeline
        showTimestamps={false}
        itinerary={[
          {
            day: 1,
            date: '2026-12-10',
            areaFocus: 'Amber Fort',
            stayCity: 'Jaipur',
            meals: 'Breakfast included',
            imageSearchTerm: 'Amber Fort Jaipur',
            timeline: [
              {
                time: '09:00 AM',
                details: '• Sights & Exploration:\n  - Tour Amber Fort',
              },
            ],
          },
        ]}
      />
    );

    expect(html).not.toContain('09:00 AM');
    expect(html).toContain('Sights &amp; Exploration');
    expect(html).toContain('Tour Amber Fort');
    expect(html).toContain('Hide All Subpoints');
  });
});
