import { describe, expect, it } from 'vitest';
import {
  catalogReviewIsStale,
  catalogUrlIdentity,
  parseCatalogCard,
  validateCatalogCard,
  validatedCatalogSeed,
  type CatalogCard,
} from '@/lib/ai/catalog-card';
import { discoverCatalogSeed } from '@/lib/ai/catalog-seed';

const draft: CatalogCard = {
  id: 'tool-example',
  name: 'Example',
  category: 'دستیار هوشمند',
  description: 'توضیح ابزار',
  plan: 'شرایط دسترسی',
  url: 'https://tools.example.test/example',
  source: 'https://tools.example.test/pricing',
  access: 'limited-free',
  status: 'draft',
  reviewedOn: '2026-12-12',
  guideSlug: null,
};
const today = '2026-12-12';

describe('Discover catalog card', () => {
  it('accepts the verified published cards and preserves their identifiers', () => {
    expect(discoverCatalogSeed.map((card) => card.id)).toEqual([
      'qwen',
      'mistral-vibe',
      'capcut',
      'google-flow',
      'ai-hub',
      'picsart',
      'photo-lab',
      '1xai',
      'dreamina',
    ]);
    expect(
      discoverCatalogSeed.every((card) => validateCatalogCard(card, '2026-12-13').length === 0),
    ).toBe(true);
  });

  it.each(['trial', 'paid', 'one-time-credits', 'unknown'] as const)(
    'allows %s as draft and rejects publication in the free catalog',
    (access) => {
      expect(validateCatalogCard({ ...draft, access }, today)).toEqual([]);
      expect(validateCatalogCard({ ...draft, access, status: 'published' }, today)).toContain(
        'publishedAccess',
      );
    },
  );

  it('rejects invalid URLs, guide slugs, future dates and impossible dates', () => {
    const invalid = {
      ...draft,
      url: 'http://tools.example.test/example',
      source: 'https://name:password@docs.example.test/',
      guideSlug: '../private',
      reviewedOn: '2026-02-30',
    };
    expect(validateCatalogCard(invalid, today)).toEqual([
      'url',
      'source',
      'reviewedOn',
      'guideSlug',
    ]);
    expect(validateCatalogCard({ ...draft, reviewedOn: '2026-12-13' }, today)).toEqual([
      'reviewedOn',
    ]);
  });

  it('matches duplicate URL spellings while keeping distinct tool paths', () => {
    expect(catalogUrlIdentity('https://www.example.test/tool/?b=2&a=1#about')).toBe(
      catalogUrlIdentity('https://example.test/tool?a=1&b=2'),
    );
    expect(catalogUrlIdentity('https://example.test/tool-a')).not.toBe(
      catalogUrlIdentity('https://example.test/tool-b'),
    );
    expect(() => validatedCatalogSeed([draft, { ...draft, id: 'another-id' }])).toThrow(
      'duplicate',
    );
  });

  it('handles raw payloads and returns only explicit card fields', () => {
    expect(parseCatalogCard(null, today)).toEqual({ ok: false, errors: ['card'] });
    expect(parseCatalogCard({ ...draft, url: 3 }, today)).toEqual({ ok: false, errors: ['url'] });
    expect(parseCatalogCard({ ...draft, access: 'other' }, today)).toEqual({
      ok: false,
      errors: ['access'],
    });
    expect(parseCatalogCard({ ...draft, auditActor: 'fake' }, today)).toEqual({
      ok: true,
      card: draft,
    });
  });

  it('preserves regional evidence and requires a note with a valid source', () => {
    const region = {
      regionNote: 'دسترسی محدود است.',
      regionSource: 'https://docs.example.test/regions',
    };
    expect(parseCatalogCard({ ...draft, ...region, regionPrivate: 'discard' }, today)).toEqual({
      ok: true,
      card: { ...draft, ...region },
    });
    expect(parseCatalogCard({ ...draft, regionNote: region.regionNote }, today)).toEqual({
      ok: false,
      errors: ['regionSource'],
    });
    expect(parseCatalogCard({ ...draft, ...region, regionNote: ' ' }, today)).toEqual({
      ok: false,
      errors: ['regionNote'],
    });
  });
  it('flags a review at the age boundary', () => {
    expect(catalogReviewIsStale('2026-12-11', today, 1)).toBe(true);
    expect(catalogReviewIsStale('2026-12-12', today, 1)).toBe(false);
  });
});
