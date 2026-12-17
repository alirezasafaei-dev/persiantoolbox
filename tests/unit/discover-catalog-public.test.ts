import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { discoverCatalogSeed } from '@/lib/ai/catalog-seed';

const list = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/discoverCatalog', () => ({ listCatalogRecords: list }));

import sitemap from '@/app/sitemap';
import { generateMetadata } from '@/app/ai/page';
import { getPublicDiscoverCatalog } from '@/lib/server/publicDiscoverCatalog';

const seed = discoverCatalogSeed[0];
if (!seed) {
  throw new Error('Missing fixture');
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://fixture.example.test/unused');
  list.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe('public Discover catalog', () => {
  it('exposes only valid published cards, without admin version metadata', async () => {
    list.mockResolvedValue([
      { ...seed, version: 3 },
      { ...seed, id: 'hidden-draft', status: 'draft', version: 1 },
      { ...seed, id: 'hidden-inactive', status: 'inactive', version: 2 },
      { ...seed, id: 'hidden-trial', access: 'trial', version: 4 },
    ]);

    expect(await getPublicDiscoverCatalog()).toEqual([seed]);
    expect(
      (await sitemap()).find((entry) => new URL(entry.url).pathname === '/ai')?.lastModified,
    ).toBe(seed.reviewedOn);
    expect((await generateMetadata()).robots).toBeUndefined();
  });

  it('omits an empty catalog from the sitemap and marks the page noindex', async () => {
    list.mockResolvedValue([{ ...seed, status: 'inactive', version: 2 }]);
    expect(await getPublicDiscoverCatalog()).toEqual([]);
    expect((await sitemap()).map((entry) => new URL(entry.url).pathname)).not.toContain('/ai');
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: true });
  });

  it('preserves the rest of the sitemap while storage is unavailable', async () => {
    list.mockRejectedValue(new Error('Unavailable'));
    expect(await getPublicDiscoverCatalog()).toBeNull();
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain('/');
    expect(paths).not.toContain('/ai');
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: true });
  });
});
