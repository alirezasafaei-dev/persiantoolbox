import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as checkout } from '@/app/api/subscription/checkout/route';
import { GET as callback, POST as confirm } from '@/app/api/subscription/confirm/route';
import { GET as history } from '@/app/api/payments/history/route';
import type { NextRequest } from 'next/server';
import { query } from '@/lib/server/db';

const fixture = vi.hoisted(() => ({ userId: '' }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: async () => ({ id: fixture.userId }) }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock('@/lib/server/subscriptionPlans', () => ({
  getPlanByIdAsync: async () => ({ id: 'pack-3', title: 'fixture', price: 250, periodDays: 30 }),
}));

const database = process.env['PT347_TEST_DATABASE_URL'];
const start = Date.UTC(2026, 11, 12);
const lifetime = 30 * 60 * 1000;
const origin = 'https://persiantoolbox.ir';
let sequence: number;
let gatewayStatus: string;
let inquiryError: 'http' | 'network' | 'timeout' | 'invalid' | undefined;
let verifyCode: number;
let verifyHttp: number;
let verifyCount: number;
let verifyResponseAmount: number;

function request(path: string, body: Record<string, unknown>) {
  return new Request(origin + path, { method: 'POST', body: JSON.stringify(body) });
}

const historyRows = async () =>
  (await (await history(new Request(`${origin}/api/payments/history`) as NextRequest)).json())
    .payments;
const buy = () => checkout(request('/api/subscription/checkout', { planId: 'pack-3' }));
const refresh = (paymentId: string) =>
  confirm(request('/api/subscription/confirm', { paymentId, refresh: true }));
const outcome = async (id: string) => (await (await refresh(id)).json()).outcome;
const payments = async () =>
  (
    await query<{
      id: string;
      status: string;
      gateway_authority: string;
      failure_code: string;
    }>('SELECT id, status, gateway_authority, failure_code FROM payments WHERE user_id = $1', [
      fixture.userId,
    ])
  ).rows;

async function startCheckout() {
  expect((await buy()).status).toBe(200);
  const [payment] = await payments();
  if (!payment) throw new Error('Missing fixture payment');
  return payment;
}

const deliveryCount = async () =>
  (
    await query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM payment_fulfillments f JOIN payments p ON p.id = f.payment_id WHERE p.user_id = $1',
      [fixture.userId],
    )
  ).rows[0]?.count;

describe.skipIf(!database)('ZarinPal subscription lifecycle with isolated PostgreSQL', () => {
  beforeEach(async () => {
    const url = new URL(database ?? '');
    if (
      url.protocol !== 'postgresql:' ||
      url.hostname !== '127.0.0.1' ||
      url.pathname !== '/pt347_fixture' ||
      url.port !== '54339'
    ) {
      throw new Error('Expected the dedicated loopback PostgreSQL fixture');
    }
    vi.stubEnv('DATABASE_URL', url.toString());
    vi.stubEnv('ZARINPAL_MERCHANT_ID', 'fixture-merchant');
    vi.stubEnv('ZARINPAL_MODE', 'production');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);
    fixture.userId = randomUUID();
    await query(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)',
      [fixture.userId, `${fixture.userId}@example.invalid`, 'fixture', Date.now()],
    );

    sequence = 0;
    gatewayStatus = 'IN_BANK';
    inquiryError = undefined;
    verifyCode = 100;
    verifyHttp = 200;
    verifyCount = 0;
    verifyResponseAmount = 2500;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const endpoint = new URL(url);
        expect(endpoint.origin).toBe('https://payment.zarinpal.com');
        const body = JSON.parse(String(init?.body));
        expect(body.merchant_id).toBe('fixture-merchant');
        if (endpoint.pathname.endsWith('/request.json')) {
          expect(body.amount).toBe(2500);
          expect(body.metadata.order_id).toMatch(/^[a-f0-9-]{36}$/);
          sequence++;
          return Response.json({
            data: { code: 100, authority: randomUUID().replaceAll('-', '') },
          });
        }
        expect(body.authority).toMatch(/^[a-z0-9]+$/);
        if (endpoint.pathname.endsWith('/inquiry.json')) {
          if (inquiryError === 'network') throw new TypeError('Fixture network failure');
          if (inquiryError === 'timeout') throw new DOMException('Fixture timeout', 'TimeoutError');
          if (inquiryError === 'invalid')
            return Response.json({ data: { code: 100, status: 'failed' } });
          return Response.json(
            { data: { code: 100, status: gatewayStatus }, errors: [] },
            { status: inquiryError === 'http' ? 429 : 200 },
          );
        }
        expect(endpoint.pathname.endsWith('/verify.json')).toBe(true);
        expect(body.amount).toBe(2500);
        verifyCount++;
        return Response.json(
          { data: { code: verifyCode, ref_id: fixture.userId, amount: verifyResponseAmount } },
          { status: verifyHttp },
        );
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('creates only one row and one gateway session on simultaneous checkout', async () => {
    const results = await Promise.all([buy(), buy(), buy()]);
    expect(results.map((response) => response.status).sort()).toEqual([200, 409, 409]);
    expect(await payments()).toHaveLength(1);
    expect(sequence).toBe(1);
  });

  it('keeps canceled and abandoned sessions eligible to resume and blocks a replacement', async () => {
    const payment = await startCheckout();
    const returned = await callback(
      new Request(
        `${origin}/api/subscription/confirm?Status=NOK&Authority=${payment.gateway_authority}`,
      ),
    );
    expect(returned.status).toBe(307);
    expect((await payments())[0]?.status).toBe('pending');
    expect(await outcome(payment.id)).toBe('pending');
    expect((await buy()).status).toBe(409);
    expect(verifyCount).toBe(0);
    expect(sequence).toBe(1);
    expect((await historyRows())[0]).toMatchObject({
      resumeUrl: `https://payment.zarinpal.com/pg/StartPay/${payment.gateway_authority}`,
      expiresAt: start + lifetime,
    });
    vi.setSystemTime(start + lifetime);
    expect((await historyRows())[0]).not.toHaveProperty('resumeUrl');
  });

  it.each([lifetime, lifetime + 1000])(
    'opens checkout at elapsed %i only with FAILED',
    async (elapsed) => {
      const payment = await startCheckout();
      gatewayStatus = 'FAILED';
      vi.setSystemTime(start + lifetime - 1000);
      expect(await outcome(payment.id)).toBe('pending');
      expect((await buy()).status).toBe(409);
      vi.setSystemTime(start + elapsed);
      expect(await outcome(payment.id)).toBe('expired');
      expect((await payments())[0]).toMatchObject({
        status: 'failed',
        failure_code: 'ZARINPAL_AUTHORITY_EXPIRED',
      });
      const results = await Promise.all([buy(), buy()]);
      expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(await payments()).toHaveLength(2);
      expect(sequence).toBe(2);
    },
  );

  it.each(['http', 'network', 'timeout', 'invalid', undefined] as const)(
    'blocks replacement after 30 minutes on unresolved Inquiry (%s)',
    async (mode) => {
      const payment = await startCheckout();
      vi.setSystemTime(start + lifetime + 1000);
      inquiryError = mode;
      gatewayStatus = mode ? 'FAILED' : 'IN_BANK';
      expect(await outcome(payment.id)).not.toBe('expired');
      expect((await buy()).status).toBe(409);
      expect(sequence).toBe(1);
    },
  );

  it.each(['PAID', 'VERIFIED'])(
    'verifies %s and delivers exactly once despite duplicate callbacks',
    async (status) => {
      const payment = await startCheckout();
      gatewayStatus = status;
      verifyCode = status === 'VERIFIED' ? 101 : 100;
      const returned = () =>
        callback(
          new Request(
            `${origin}/api/subscription/confirm?Status=OK&Authority=${payment.gateway_authority}`,
          ),
        );
      await Promise.all([refresh(payment.id), returned(), returned()]);
      expect((await payments())[0]?.status).toBe('completed');
      expect(verifyCount).toBeGreaterThan(0);
      expect(await deliveryCount()).toBe(1);
      expect((await returned()).headers.get('location')).toContain('/payments/success');
      const subscriptions = await query('SELECT expires_at FROM subscriptions WHERE user_id = $1', [
        fixture.userId,
      ]);
      expect(subscriptions.rows).toHaveLength(1);
      expect(Number(subscriptions.rows[0]?.['expires_at'])).toBe(start + 30 * 86400_000);
    },
  );

  it('keeps REVERSED in its own reconciliation state without delivering or retrying', async () => {
    const payment = await startCheckout();
    gatewayStatus = 'REVERSED';
    expect(await outcome(payment.id)).toBe('review');
    expect((await payments())[0]).toMatchObject({
      status: 'reconciliation_required',
      failure_code: 'ZARINPAL_REVERSED',
    });
    expect((await buy()).status).toBe(409);
    expect(verifyCount).toBe(0);
    expect(await deliveryCount()).toBe(0);
  });

  it.each(['temporary', '429', 'amount'] as const)(
    'leaves Verify %s unresolved and retries the same payment',
    async (mode) => {
      const payment = await startCheckout();
      gatewayStatus = 'PAID';
      if (mode === 'temporary') verifyCode = -12;
      if (mode === '429') verifyHttp = 429;
      if (mode === 'amount') verifyResponseAmount = 2700;
      expect(await outcome(payment.id)).toBe('pending');
      expect((await buy()).status).toBe(409);
      expect(await deliveryCount()).toBe(0);
      verifyCode = 101;
      verifyHttp = 200;
      verifyResponseAmount = 2500;
      gatewayStatus = 'VERIFIED';
      expect(await outcome(payment.id)).toBe('confirmed');
      expect(await deliveryCount()).toBe(1);
    },
  );

  it('keeps legacy payments without reliable time and mismatched amounts in review', async () => {
    const payment = await startCheckout();
    await query("UPDATE payments SET metadata = metadata - 'authorityObservedAt' WHERE id = $1", [
      payment.id,
    ]);
    vi.setSystemTime(start + lifetime + 1000);
    gatewayStatus = 'FAILED';
    expect(await outcome(payment.id)).toBe('legacy_observed');
    await query('UPDATE payments SET gateway_amount_irr = 2600 WHERE id = $1', [payment.id]);
    gatewayStatus = 'VERIFIED';
    expect(await outcome(payment.id)).toBe('review');
    expect(verifyCount).toBe(0);
    expect((await buy()).status).toBe(409);
  });

  it('can recover a legacy failed row after observing the same Authority and rechecking', async () => {
    const payment = await startCheckout();
    await query(
      "UPDATE payments SET status = 'failed', failure_code = 'GATEWAY_FAILED', metadata = metadata - 'authorityObservedAt' WHERE id = $1",
      [payment.id],
    );
    gatewayStatus = 'FAILED';
    expect((await buy()).status).toBe(409);
    expect(await outcome(payment.id)).toBe('legacy_observed');
    vi.setSystemTime(start + lifetime);
    expect(await outcome(payment.id)).toBe('expired');
    expect((await buy()).status).toBe(200);
  });

  it('retries atomic fulfillment after a verified transaction fails to deliver', async () => {
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    await query(
      `ALTER TABLE subscriptions ADD CONSTRAINT fixture_delivery_failure CHECK (user_id <> '${fixture.userId}')`,
    );
    try {
      expect(await outcome(payment.id)).toBe('pending');
      expect((await payments())[0]?.status).toBe('pending');
      expect(await deliveryCount()).toBe(0);
    } finally {
      await query('ALTER TABLE subscriptions DROP CONSTRAINT fixture_delivery_failure');
    }
    gatewayStatus = 'VERIFIED';
    verifyCode = 101;
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await deliveryCount()).toBe(1);
  });

  it('checks ownership before a provider request', async () => {
    const payment = await startCheckout();
    fixture.userId = randomUUID();
    expect((await refresh(payment.id)).status).toBe(403);
    expect(verifyCount).toBe(0);
  });

  it('routes ambiguous historical completion without delivery to reconciliation', async () => {
    const payment = await startCheckout();
    await query("UPDATE payments SET status = 'completed' WHERE id = $1", [payment.id]);
    gatewayStatus = 'VERIFIED';
    expect((await buy()).status).toBe(409);
    expect(await outcome(payment.id)).toBe('review');
    expect(await deliveryCount()).toBe(0);
  });
});
