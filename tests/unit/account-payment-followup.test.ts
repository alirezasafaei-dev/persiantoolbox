import { beforeEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/auth/me/route';

const mocks = vi.hoisted(() => ({ user: vi.fn(), subscription: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: mocks.user }));
vi.mock('@/lib/server/db', () => ({ query: mocks.query }));
vi.mock('@/lib/subscriptions/subscription-manager', () => ({
  getActiveSubscription: mocks.subscription,
}));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/request-observability', () => ({ logApiEvent: () => {} }));

const request = (suffix = '?include=subscription') =>
  new Request(`https://example.invalid/api/auth/me${suffix}`);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: 'fixture-owner', passwordHash: 'fixture' });
  mocks.query.mockResolvedValue({ rows: [{ awaiting: false }] });
});

it('preserves the default auth contract and makes no payment lookup for guests', async () => {
  expect(await (await GET(request(''))).json()).toEqual({
    ok: true,
    user: { id: 'fixture-owner' },
  });
  mocks.user.mockResolvedValue(null);
  expect((await GET(request())).status).toBe(401);
  expect(mocks.query).not.toHaveBeenCalled();
});

it('distinguishes no active subscription from a payment awaiting fulfillment', async () => {
  const empty = await GET(request());
  expect(empty.headers.get('cache-control')).toBe('private, no-store');
  expect(await empty.json()).toMatchObject({
    subscription: null,
    subscriptionState: 'verified',
    awaitingFulfillment: false,
  });
  mocks.query.mockResolvedValue({ rows: [{ awaiting: true }] });
  expect(await (await GET(request())).json()).toMatchObject({
    subscriptionState: 'verified',
    awaitingFulfillment: true,
  });
  expect(mocks.query).toHaveBeenLastCalledWith(expect.stringContaining('p.user_id = $1'), [
    'fixture-owner',
  ]);
  const [sql] = mocks.query.mock.lastCall ?? [];
  expect(sql).toContain('s.user_id = p.user_id');
  expect(sql).toContain('s.payment_id = p.id');
  expect(sql).toContain('f.payment_id = p.id AND f.subscription_id = s.id');
  expect(sql).toContain("s.plan_id = p.metadata->>'planId'");
});

it('returns a verified active subscription but fails closed on payment lookup failure', async () => {
  mocks.subscription.mockResolvedValue({
    id: 'fixture-plan',
    planId: 'basic',
    status: 'active',
    startDate: '2026-12-03',
    endDate: '2027-01-03',
  });
  expect(await (await GET(request())).json()).toMatchObject({
    subscriptionState: 'verified',
    subscription: { planId: 'basic', status: 'active' },
  });
  mocks.query.mockRejectedValue(new Error('fixture unavailable'));
  expect(await (await GET(request())).json()).toMatchObject({
    subscriptionState: 'unavailable',
    subscription: null,
  });
});
