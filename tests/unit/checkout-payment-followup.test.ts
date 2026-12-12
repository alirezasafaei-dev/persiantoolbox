import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/subscription/checkout/route';

const mocks = vi.hoisted(() => ({ query: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/server/db', () => ({ query: mocks.query }));
vi.mock('@/lib/payments/payment-integration', () => ({ createPaymentCheckout: mocks.create }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: async () => ({ id: 'fixture-owner' }) }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock('@/lib/server/subscriptionPlans', () => ({
  getPlanByIdAsync: async () => ({ id: 'pack-3', title: 'fixture', price: 100, periodDays: 30 }),
}));

const request = () =>
  new Request('https://persiantoolbox.ir/api/subscription/checkout', {
    method: 'POST',
    body: JSON.stringify({ planId: 'pack-3' }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.create.mockResolvedValue({
    payment: { id: 'fixture' },
    checkoutUrl: 'https://example.invalid/fixture',
  });
});

it('blocks checkout before creating a gateway session when a prior payment awaits fulfillment', async () => {
  mocks.query.mockResolvedValue({ rows: [{ awaiting: true }] });
  const response = await POST(request());
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: 'PAYMENT_FOLLOWUP_REQUIRED' });
  expect(mocks.create).not.toHaveBeenCalled();
});

it('fails closed if payment follow-up state cannot be read', async () => {
  mocks.query.mockRejectedValue(new Error('fixture unavailable'));
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: 'PAYMENT_STATUS_UNAVAILABLE' });
  expect(mocks.create).not.toHaveBeenCalled();
});

it('preserves checkout when no previous payment awaits fulfillment', async () => {
  mocks.query.mockResolvedValue({ rows: [{ awaiting: false }] });
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('p.user_id = $1'), [
    'fixture-owner',
  ]);
  expect(mocks.create).toHaveBeenCalledTimes(1);
});
