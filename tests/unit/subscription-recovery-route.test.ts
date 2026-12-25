import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/subscription/recovery/route';

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  sameOrigin: vi.fn(),
  enabled: vi.fn(),
  limit: vi.fn(),
  recover: vi.fn(),
}));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: mocks.user }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: mocks.sameOrigin }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: mocks.enabled }));
vi.mock('@/lib/server/rateLimit', () => ({ rateLimit: mocks.limit }));
vi.mock('@/lib/payments/subscription-payment-session', () => ({
  recoverSubscriptionPaymentHolds: mocks.recover,
}));

const request = () =>
  new Request('https://example.invalid/api/subscription/recovery', {
    method: 'POST',
    body: JSON.stringify({ userId: 'foreign-account', paymentId: 'foreign-payment' }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: 'fixture-account' });
  mocks.sameOrigin.mockReturnValue(true);
  mocks.enabled.mockReturnValue(true);
  mocks.limit.mockResolvedValue({ allowed: true, resetAt: Date.now() + 60_000 });
  mocks.recover.mockResolvedValue({
    busy: false,
    awaiting: true,
    checked: 1,
    released: 0,
    observed: 0,
    paidReview: 1,
  });
});

it('derives recovery exclusively from the session and returns aggregate state only', async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(await response.json()).toEqual({
    ok: true,
    busy: false,
    awaiting: true,
    checked: 1,
    released: 0,
    observed: 0,
    paidReview: 1,
  });
  expect(mocks.recover).toHaveBeenCalledWith('fixture-account');
  expect(mocks.limit).toHaveBeenCalledWith(
    expect.stringMatching(/^subscription:recovery:[a-f0-9]{64}$/),
    { limit: 3, windowMs: 60_000 },
  );
  expect(mocks.limit.mock.calls[0]?.[0]).not.toContain('fixture-account');
});
it('rejects cross-origin and guest attempts before checking the provider', async () => {
  mocks.sameOrigin.mockReturnValue(false);
  expect((await POST(request())).status).toBe(403);
  mocks.sameOrigin.mockReturnValue(true);
  mocks.user.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(mocks.recover).not.toHaveBeenCalled();
  expect(mocks.limit).not.toHaveBeenCalled();
});
it('rate-limits recovery per account and fails closed on limiter error', async () => {
  mocks.limit.mockResolvedValue({ allowed: false, resetAt: Date.now() + 30_000 });
  const blocked = await POST(request());
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  mocks.limit.mockRejectedValue(new Error('private connection error'));
  const unavailable = await POST(request());
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toEqual({ ok: false, code: 'PAYMENT_STATUS_UNAVAILABLE' });
  expect(mocks.recover).not.toHaveBeenCalled();
});
it('reports concurrent request without releasing or opening checkout', async () => {
  mocks.recover.mockResolvedValue({ busy: true });
  const response = await POST(request());
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ ok: false, code: 'RECOVERY_IN_PROGRESS' });
});
it('does not return raw errors, payment identifiers or gateway responses', async () => {
  mocks.recover.mockRejectedValue(new Error('sensitive-authority fixture'));
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, code: 'PAYMENT_STATUS_UNAVAILABLE' });
});
