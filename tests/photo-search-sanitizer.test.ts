import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/wikimedia-query-planner', () => ({
  generateWikimediaQueriesForStops: vi.fn().mockResolvedValue([]),
}));

import {
  containsTransitNoise,
  pickVerifiedImageFromSelection,
  sanitizePhotoSearchTerm,
  sanitizeSearchQueries,
  stripTransitFromDescription,
} from '@/lib/photo-search-sanitizer';
import { cleanArea, cleanTerm } from '@/lib/site-photos';

describe('photo-search-sanitizer', () => {
  it('strips transit and transport noise while preserving destination names', () => {
    expect(sanitizePhotoSearchTerm('Jaipur transit', 'Jaipur')).toBe('Jaipur');
    expect(sanitizePhotoSearchTerm('Delhi to Jaipur (Transit)', 'Jaipur')).toBe('Jaipur');
    expect(sanitizePhotoSearchTerm('Overnight Intercity Transit', 'Varanasi')).toBe('Varanasi');
    expect(sanitizePhotoSearchTerm('Return to Delhi (Transit)', 'Jaipur')).toBe('Jaipur');
    expect(sanitizePhotoSearchTerm('Cab transfer to Amber Fort Jaipur', 'Jaipur')).toBe('Amber Fort Jaipur');
    expect(sanitizePhotoSearchTerm('Airport pickup and check-in at Goa', 'Goa')).toBe('Goa');
  });

  it('preserves real landmark and sightseeing names untouched', () => {
    expect(sanitizePhotoSearchTerm('Hawa Mahal Jaipur', 'Jaipur')).toBe('Hawa Mahal Jaipur');
    expect(sanitizePhotoSearchTerm('Dashashwamedh Ghat Varanasi', 'Varanasi')).toBe('Dashashwamedh Ghat Varanasi');
    expect(sanitizePhotoSearchTerm('Toy Train Darjeeling', 'Darjeeling')).toBe('Toy Train Darjeeling');
  });

  it('detects transit noise accurately', () => {
    expect(containsTransitNoise('Delhi to Agra (Transit)')).toBe(true);
    expect(containsTransitNoise('Overnight cab transfer')).toBe(true);
    expect(containsTransitNoise('Return to Mumbai')).toBe(true);
    expect(containsTransitNoise('Taj Mahal Agra')).toBe(false);
  });

  it('filters transit clauses out of stop descriptions', () => {
    const desc =
      'Cab pickup from Delhi airport at 06:00 AM; Evening Ganga Aarti at Dashashwamedh Ghat; Overnight check-in at hotel';
    expect(stripTransitFromDescription(desc)).toBe('Evening Ganga Aarti at Dashashwamedh Ghat');
  });

  it('removes transit queries and falls back to destination when all queries are transit', () => {
    expect(
      sanitizeSearchQueries(
        ['Overnight Intercity Transit', 'Cab transfer', 'Departure leg'],
        'Udaipur'
      )
    ).toEqual(['Udaipur']);

    expect(
      sanitizeSearchQueries(
        ['Jaipur transit', 'Hawa Mahal Jaipur', 'Amber Fort Jaipur'],
        'Jaipur'
      )
    ).toEqual(['Jaipur', 'Hawa Mahal Jaipur', 'Amber Fort Jaipur']);
  });

  it('cleans transit noise in site-photos cleanTerm and cleanArea', () => {
    expect(cleanTerm('Morning transit to Amber Fort Jaipur')).toBe('Amber Fort Jaipur');
    expect(cleanTerm('Jaipur railway station departure')).toBe('Jaipur');
    expect(cleanArea('Delhi to Jaipur (Transit)')).toBe('Delhi to Jaipur');
    expect(cleanArea('Jaipur (Transit)')).toBe('Jaipur');
  });

  it('strips photo-request meta words so API queries stay clean', () => {
    expect(sanitizePhotoSearchTerm('Dal Lake photos Srinagar', 'Srinagar')).toBe('Dal Lake Srinagar');
    expect(sanitizePhotoSearchTerm('Show photo of Amber Fort Jaipur', 'Jaipur')).toBe('Amber Fort Jaipur');
    expect(sanitizePhotoSearchTerm('4K HD aesthetic wallpaper Baga Beach Goa', 'Goa')).toBe('Baga Beach Goa');
    expect(sanitizePhotoSearchTerm('Light and Sound Show Red Fort Delhi', 'Delhi')).toBe('Light and Sound Show Red Fort Delhi');
  });

  it('prefers a verified alternative image when regenerating over an existing image URL', () => {
    const selection = {
      status: 'selected',
      selected_image: {
        thumbnail_url: 'https://upload.wikimedia.org/img1.jpg',
        image_url: 'https://upload.wikimedia.org/img1-orig.jpg',
        confidence: 'high',
        score: 92,
      },
      alternatives: [
        {
          thumbnail_url: 'https://upload.wikimedia.org/img2.jpg',
          image_url: 'https://upload.wikimedia.org/img2-orig.jpg',
          confidence: 'high',
          score: 89,
          attribution: { credit_text: 'Photo 2' },
        },
      ],
      attribution: { credit_text: 'Photo 1' },
    };

    const refreshed = pickVerifiedImageFromSelection(selection, 'https://upload.wikimedia.org/img1.jpg');
    expect(refreshed.url).toBe('https://upload.wikimedia.org/img2.jpg');
    expect(refreshed.confidence).toBe('high');

    const freshLoad = pickVerifiedImageFromSelection(selection, undefined);
    expect(freshLoad.url).toBe('https://upload.wikimedia.org/img1.jpg');
  });
});
