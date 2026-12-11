import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATCH } from '@/app/api/admin/users/[id]/route';

const { authorize, query } = vi.hoisted(() => ({ authorize: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: authorize }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/db', () => ({ query }));
vi.mock('@/lib/server/request-observability', () => ({ logApiEvent: vi.fn() }));

describe('admin user updates', () => {
  const update = (body: unknown) =>
    PATCH(
      new Request('https://example.test/api/admin/users/test', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: 'test' }) },
    );

  beforeEach(() => {
    vi.resetAllMocks();
    authorize.mockResolvedValue({ ok: true, user: { id: 'admin' } });
  });

  it('rejects invalid input without making a partial update', async () => {
    expect((await update({ role: 'editor', banned: 'false' })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('reports a missing user rather than claiming success', async () => {
    query.mockResolvedValue({ rows: [] });
    expect((await update({ role: 'editor' })).status).toBe(404);
  });

  it('confirms success only after the database returns the updated user', async () => {
    query.mockResolvedValue({ rows: [{ id: 'test' }] });
    const result = await update({ role: 'editor', banned: true });
    expect(await result.json()).toEqual({ ok: true });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toEqual(['editor', true, 'test']);
  });
  it('updates a role without requiring the ban column on older databases', async () => {
    query.mockResolvedValue({ rows: [{ id: 'test' }] });
    expect((await update({ role: 'editor' })).status).toBe(200);
    expect(query.mock.calls[0]?.[0]).not.toContain('banned');
  });

  it('returns an unavailable-state conflict if an older database cannot store a ban', async () => {
    query.mockRejectedValue({ code: '42703' });
    expect((await update({ role: 'editor', banned: true })).status).toBe(409);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('rejects empty or malformed updates before querying', async () => {
    for (const body of [null, [], {}]) {
      expect((await update(body)).status).toBe(400);
    }
    expect(query).not.toHaveBeenCalled();
  });
});
