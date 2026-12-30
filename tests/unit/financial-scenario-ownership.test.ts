import { beforeEach, expect, it, vi } from 'vitest';
import { GET as list } from '@/app/api/financial/scenarios/route';
import { GET as detail, DELETE as remove } from '@/app/api/financial/scenarios/[id]/route';

const stubs = vi.hoisted(() => ({ user: vi.fn(), origin: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: stubs.user }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: stubs.origin }));
vi.mock('@/lib/server/db', () => ({ query: stubs.query }));

const request = new Request('https://example.invalid/api/financial/scenarios/example');
const context = { params: Promise.resolve({ id: 'example' }) };
beforeEach(() => {
  vi.resetAllMocks();
  stubs.user.mockResolvedValue({ id: 'current-owner' });
  stubs.origin.mockReturnValue(true);
  stubs.query.mockResolvedValue({ rows: [{ id: 'example' }], rowCount: 1 });
});

it('limits both reads to the authenticated owner and forbids shared caching', async () => {
  for (const [reply, params] of [
    [await list(request), ['current-owner']],
    [await detail(request, context), ['example', 'current-owner']],
  ] as const) {
    expect(reply.ok).toBe(true);
    expect(reply.headers.get('Cache-Control')).toBe('private, no-store');
    expect(stubs.query).toHaveBeenCalledWith(expect.stringContaining('user_id = $'), params);
  }
});

it('confirms only an actual owner-scoped deletion and makes absence indistinguishable from non-ownership', async () => {
  stubs.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
  const absent = await remove(request, context);
  expect(absent.status).toBe(404);
  expect((await absent.json()).ok).toBe(false);
  expect(stubs.query).toHaveBeenCalledWith(expect.stringContaining('id = $1 AND user_id = $2'), [
    'example',
    'current-owner',
  ]);
  expect((await (await remove(request, context)).json()).ok).toBe(true);
});

it('checks origin and session before deleting', async () => {
  stubs.origin.mockReturnValueOnce(false);
  expect((await remove(request, context)).status).toBe(403);
  stubs.user.mockResolvedValue(null);
  expect((await remove(request, context)).status).toBe(401);
  expect(stubs.query).not.toHaveBeenCalled();
});
