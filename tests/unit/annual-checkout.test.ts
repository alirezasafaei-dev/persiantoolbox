import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST } from '@/app/api/subscription/checkout/route';
const mocks = vi.hoisted(() => ({ query: vi.fn(), create: vi.fn(), annualEnabled: true }));
vi.mock('@/lib/pricing/annual-rollout', () => ({
  isAnnualCheckoutEnabled: () => mocks.annualEnabled,
}));
vi.mock('@/lib/server/db', () => ({ query: mocks.query }));
vi.mock('@/lib/payments/payment-integration', () => ({ createPaymentCheckout: mocks.create }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: async () => ({ id: 'fixture' }) }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
const buy = (body: Record<string, unknown>) =>
  POST(
    new Request('https://persiantoolbox.ir/api/subscription/checkout', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
let temp: string;
beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'pt-annual-pricing-'));
  vi.resetAllMocks();
  mocks.annualEnabled = true;
  vi.stubEnv('EXPORT_TOKEN_SECRET', 'synthetic-annual-fixture');
  vi.stubEnv('PRICING_STORAGE_PATH', join(temp, 'pricing.json'));
  mocks.query.mockResolvedValue({ rows: [{ awaiting: false }] });
  mocks.create.mockResolvedValue({
    payment: { id: 'fixture' },
    checkoutUrl: 'https://example.invalid/fixture',
  });
});
it('creates the advertised annual Basic order at 890000 Toman for 365 days', async () => {
  expect(
    (await buy({ planId: 'basic', billingPeriod: 'yearly', amountToman: 890000, periodDays: 365 }))
      .status,
  ).toBe(200);
  expect(mocks.create).toHaveBeenCalledWith(
    'fixture',
    890000,
    'zarinpal',
    expect.any(String),
    expect.any(String),
    expect.objectContaining({ billingPeriod: 'yearly', periodDays: 365 }),
  );
});
it('rejects stale or tampered quote before reserving any payment', async () => {
  expect(
    (await buy({ planId: 'basic', billingPeriod: 'yearly', amountToman: 99000, periodDays: 30 }))
      .status,
  ).toBe(409);
  expect(mocks.create).not.toHaveBeenCalled();
});
it('does not advertise or accept annual team or pack', async () => {
  for (const planId of ['team', 'pack-3', 'free']) {
    expect(
      (await buy({ planId, billingPeriod: 'yearly', amountToman: 890000, periodDays: 365 })).status,
    ).toBe(400);
  }
  expect(mocks.create).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(join(temp, 'pricing.json'), { force: true });
  // Empty fixture directory only; no recursive cleanup.
});

it.each([
  ['standard', 1790000],
  ['pro', 3590000],
] as const)('uses advertised annual price for %s', async (planId, amountToman) => {
  expect(
    (await buy({ planId, billingPeriod: 'yearly', amountToman, periodDays: 365 })).status,
  ).toBe(200);
  expect(mocks.create).toHaveBeenCalledWith(
    'fixture',
    amountToman,
    'zarinpal',
    expect.any(String),
    expect.any(String),
    expect.objectContaining({ billingPeriod: 'yearly', periodDays: 365 }),
  );
});

it('honors a real saved admin override, rejects last displayed stale price, and blocks disabled plan', async () => {
  writeFileSync(
    join(temp, 'pricing.json'),
    JSON.stringify({
      plans: { basic: { yearlyPrice: 910000 }, pro: { enabled: false } },
      topUps: {},
      updatedAt: 123,
    }),
  );
  expect(
    (await buy({ planId: 'basic', billingPeriod: 'yearly', amountToman: 890000, periodDays: 365 }))
      .status,
  ).toBe(409);
  expect(
    (await buy({ planId: 'pro', billingPeriod: 'yearly', amountToman: 3590000, periodDays: 365 }))
      .status,
  ).toBe(400);
  expect(mocks.create).not.toHaveBeenCalled();
  expect(
    (await buy({ planId: 'basic', billingPeriod: 'yearly', amountToman: 910000, periodDays: 365 }))
      .status,
  ).toBe(200);
  expect(mocks.create).toHaveBeenCalledWith(
    'fixture',
    910000,
    'zarinpal',
    expect.any(String),
    expect.any(String),
    expect.objectContaining({ billingPeriod: 'yearly' }),
  );
});

it('fails closed on corrupted pricing or unavailable signing secret', async () => {
  writeFileSync(join(temp, 'pricing.json'), '{malformed');
  const request = {
    planId: 'basic',
    billingPeriod: 'yearly',
    amountToman: 890000,
    periodDays: 365,
  };
  expect((await buy(request)).status).toBe(503);
  writeFileSync(join(temp, 'pricing.json'), JSON.stringify({ plans: {}, topUps: {} }));
  vi.stubEnv('EXPORT_TOKEN_SECRET', '');
  vi.stubEnv('NEXTAUTH_SECRET', '');
  expect((await buy(request)).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
});

it('requires exact explicit annual quote even from a custom client', async () => {
  expect((await buy({ planId: 'basic', billingPeriod: 'yearly' })).status).toBe(409);
  expect((await buy({ planId: 'basic', billingPeriod: 'foo' })).status).toBe(400);
  expect(mocks.create).not.toHaveBeenCalled();
});

it('phase one refuses annual before DB/provider but still allows monthly', async () => {
  mocks.annualEnabled = false;
  expect(
    (await buy({ planId: 'basic', billingPeriod: 'yearly', amountToman: 890000, periodDays: 365 }))
      .status,
  ).toBe(503);
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
  expect((await buy({ planId: 'basic' })).status).toBe(200);
  expect(mocks.create).toHaveBeenCalledTimes(1);
});

it('refuses monthly defaults and public price fallback on damaged saved settings', async () => {
  writeFileSync(
    join(temp, 'pricing.json'),
    JSON.stringify({ plans: { basic: { price: 'unreadable' } }, topUps: {} }),
  );
  const order = await buy({
    planId: 'basic',
    billingPeriod: 'monthly',
    amountToman: 99000,
    periodDays: 30,
  });
  expect(order.status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
  const prices = await import('@/app/api/pricing/route');
  expect((await prices.GET()).status).toBe(503);
});

it.each([
  ['pack-3', 49000],
  ['basic', 99000],
  ['standard', 199000],
  ['pro', 399000],
  ['team', 999000],
] as const)(
  'honors the monthly quote and rejects stale price or duration for %s',
  async (planId, amountToman) => {
    const order = { planId, amountToman, periodDays: 30, billingPeriod: 'monthly' };
    expect((await buy({ ...order, amountToman: amountToman + 1 })).status).toBe(409);
    expect((await buy({ ...order, periodDays: 365 })).status).toBe(409);
    expect(mocks.create).not.toHaveBeenCalled();
    expect((await buy(order)).status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(
      'fixture',
      amountToman,
      'zarinpal',
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ planId, periodDays: 30 }),
    );
  },
);
