import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/subscription/checkout/route';
import { isAnnualCheckoutEnabled } from '@/lib/pricing/annual-rollout';
const mocks = vi.hoisted(() => ({ query: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/server/db', () => ({ query: mocks.query }));
vi.mock('@/lib/payments/payment-integration', () => ({ createPaymentCheckout: mocks.create }));
vi.mock('@/lib/server/auth', () => ({
  getUserFromRequest: async () => ({ id: 'fixture-release' }),
}));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('EXPORT_TOKEN_SECRET', 'synthetic-release-only');
  vi.stubEnv('PRICING_STORAGE_PATH', 'missing-annual-release-fixture.json');
  mocks.query.mockResolvedValue({ rows: [{ awaiting: false }] });
  mocks.create.mockResolvedValue({
    payment: { id: 'fixture' },
    checkoutUrl: 'https://example.invalid/fixture',
  });
});
it('exact release capability gate matches the API; provider always mocked', async () => {
  const enabled = true; // Phase 2. Capability release remains the safe rollback target.
  expect(isAnnualCheckoutEnabled()).toBe(enabled);
  const response = await POST(
    new Request('https://persiantoolbox.ir/api/subscription/checkout', {
      method: 'POST',
      body: JSON.stringify({
        planId: 'basic',
        billingPeriod: 'yearly',
        amountToman: 890000,
        periodDays: 365,
      }),
    }),
  );
  expect(response.status).toBe(enabled ? 200 : 503);
  expect(mocks.create).toHaveBeenCalledTimes(enabled ? 1 : 0);
  vi.unstubAllEnvs();
});
