import { beforeEach, describe, expect, it, vi } from 'vitest';
import { discoverCatalogSeed } from '@/lib/ai/catalog-seed';

const mock = vi.hoisted(() => ({ auth: vi.fn(), list: vi.fn(), save: vi.fn() }));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: mock.auth }));
vi.mock('@/lib/blog', () => ({ getAllPosts: () => [{ slug: 'api-key-security' }] }));
vi.mock('@/lib/server/discoverCatalog', () => ({
  CatalogConflict: class CatalogConflict extends Error {},
  listCatalogRecords: mock.list,
  saveCatalogRecord: mock.save,
}));

import { GET, PUT } from '@/app/api/admin/discover-catalog/route';
import { CatalogConflict } from '@/lib/server/discoverCatalog';

const origin = 'https://persiantoolbox.example';
const url = `${origin}/api/admin/discover-catalog`;
const seed = discoverCatalogSeed[0];
if (!seed) {
  throw new Error('Missing Discover seed fixture');
}
const card = { ...seed, guideSlug: 'api-key-security' };

function edit(body: unknown, from = origin) {
  return new Request(url, { method: 'PUT', headers: { origin: from }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue({ ok: true, user: { id: 'editor-actor' } });
});

describe('Discover catalog admin API', () => {
  it('rejects cross-origin writes and unauthorized reads before storage', async () => {
    expect((await PUT(edit({ card, version: 0 }, 'https://other.example'))).status).toBe(403);
    expect(mock.auth).not.toHaveBeenCalled();
    mock.auth.mockResolvedValueOnce({ ok: false, status: 401 });
    expect((await GET(new Request(url))).status).toBe(401);
    expect(mock.list).not.toHaveBeenCalled();
    expect(mock.save).not.toHaveBeenCalled();
  });

  it('rejects malformed, trial-published, unknown guide, and invalid version payloads', async () => {
    for (const body of [
      null,
      { card: { ...card, access: 'trial' }, version: 0 },
      { card: { ...card, guideSlug: 'missing' }, version: 0 },
      { card, version: -1 },
    ]) {
      expect((await PUT(edit(body))).status).toBe(400);
    }
    expect(mock.save).not.toHaveBeenCalled();
  });

  it('uses the authenticated actor and maps competing writes to 409', async () => {
    mock.save.mockResolvedValueOnce({ ...card, version: 1 });
    const saved = await PUT(edit({ card: { ...card, auditActor: 'fake' }, version: 0 }));
    expect(saved.status).toBe(200);
    expect(saved.headers.get('cache-control')).toBe('private, no-store');
    expect(mock.save).toHaveBeenCalledWith(card, 0, 'editor-actor');
    mock.save.mockRejectedValueOnce(new CatalogConflict());
    expect((await PUT(edit({ card, version: 0 }))).status).toBe(409);
  });
});
