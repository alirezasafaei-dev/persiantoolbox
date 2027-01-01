import { randomUUID } from 'node:crypto';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GET as subscriptionStatus } from '@/app/api/subscription/status/route';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as checkout } from '@/app/api/subscription/checkout/route';
import { POST as recovery } from '@/app/api/subscription/recovery/route';
import { GET as callback, POST as confirm } from '@/app/api/subscription/confirm/route';
import { GET as history } from '@/app/api/payments/history/route';
import type * as catalog from '@/lib/server/subscriptionPlans';
import type { PlanId } from '@/lib/subscriptionPlans';
import type { NextRequest } from 'next/server';
import { query } from '@/lib/server/db';
import { up as prepareCreditFixture } from '@/lib/server/migrations/add-export-credits';
import {
  cancelReservation,
  checkCredits,
  confirmExport,
  getCreditBalance,
  reserveCredit,
} from '@/lib/server/credit-metering';
import { getSignupGiftStatus, startTrial } from '@/lib/server/trial';
import { getPaymentReceipt } from '@/lib/payments/payment-followup';
import * as paymentSession from '@/lib/payments/subscription-payment-session';

const fixture = vi.hoisted(() => ({ userId: '', annualEnabled: true, realCatalog: false }));
vi.mock('@/lib/pricing/annual-rollout', () => ({
  isAnnualCheckoutEnabled: () => fixture.annualEnabled,
}));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: async () => ({ id: fixture.userId }) }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock('@/lib/server/subscriptionPlans', () => ({
  getPlanByIdAsync: async (id: string) =>
    fixture.realCatalog
      ? (await vi.importActual<typeof catalog>('@/lib/server/subscriptionPlans')).getPlanByIdAsync(
          id as PlanId,
          'checkout',
        )
      : {
          id,
          title: 'fixture',
          price: id === 'basic' ? 99000 : 250,
          periodDays: 30,
        },
}));

const database = process.env['PT347_TEST_DATABASE_URL'];
const start = Date.UTC(2026, 11, 12);
const lifetime = 30 * 60 * 1000;
const origin = 'https://persiantoolbox.ir';
let creditFixtureReady = false;
let sequence: number;
let gatewayStatus: string;
let inquiryError: 'http' | 'network' | 'timeout' | 'invalid' | undefined;
let verifyCode: number;
let verifyHttp: number;
let verifyCount: number;
let verifyResponseAmount: number;
let expectedGatewayAmount: number;
let inquiryCount: number;
let inquiryGate: { authority: string; entered: () => void; release: Promise<void> } | undefined;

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
    if (!creditFixtureReady) {
      await prepareCreditFixture();
      creditFixtureReady = true;
    }
    vi.stubEnv('ZARINPAL_MERCHANT_ID', 'fixture-merchant');
    vi.stubEnv('ZARINPAL_MODE', 'production');
    vi.stubEnv('EXPORT_TOKEN_SECRET', 'synthetic-annual-postgres-only');
    vi.stubEnv('PRICING_STORAGE_PATH', 'non-existent-annual-fixture.json');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);
    fixture.userId = randomUUID();
    fixture.realCatalog = false;
    fixture.annualEnabled = true;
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
    expectedGatewayAmount = 2500;
    inquiryCount = 0;
    inquiryGate = undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const endpoint = new URL(url);
        expect(endpoint.origin).toBe('https://payment.zarinpal.com');
        const body = JSON.parse(String(init?.body));
        expect(body.merchant_id).toBe('fixture-merchant');
        if (endpoint.pathname.endsWith('/request.json')) {
          expect(body.amount).toBe(expectedGatewayAmount);
          expect(body.metadata.order_id).toMatch(/^[a-f0-9-]{36}$/);
          sequence++;
          return Response.json({
            data: { code: 100, authority: randomUUID().replaceAll('-', '') },
          });
        }
        expect(body.authority).toMatch(/^[a-z0-9]+$/);
        if (endpoint.pathname.endsWith('/inquiry.json')) {
          inquiryCount++;
          const gate = inquiryGate;
          if (gate && gate.authority === body.authority) {
            gate.entered();
            await gate.release;
          }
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
        expect(body.amount).toBe(expectedGatewayAmount);
        verifyCount++;
        return Response.json(
          { data: { code: verifyCode, ref_id: body.authority, amount: verifyResponseAmount } },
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

  const annualBuy = (planId = 'basic', amountToman = 890_000) =>
    checkout(
      request('/api/subscription/checkout', {
        planId,
        billingPeriod: 'yearly',
        amountToman,
        periodDays: 365,
      }),
    );
  const setAnnualAmount = (amountToman = 890_000) => {
    expectedGatewayAmount = amountToman * 10;
    verifyResponseAmount = expectedGatewayAmount;
  };
  const newestPayment = async () => {
    const result = await query<{ id: string; gateway_authority: string }>(
      'SELECT id, gateway_authority FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [fixture.userId],
    );
    if (!result.rows[0]) throw new Error('Missing annual fixture payment');
    return result.rows[0];
  };
  const activeSubscription = async () =>
    (
      await query(
        "SELECT plan_id, expires_at FROM subscriptions WHERE user_id = $1 AND status = 'active'",
        [fixture.userId],
      )
    ).rows[0];
  const fulfillAnnual = async () => {
    setAnnualAmount();
    expect((await annualBuy()).status).toBe(200);
    const payment = await newestPayment();
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    return payment;
  };

  it.each([
    ['monthly', 30, 105000],
    ['yearly', 365, 950000],
  ] as const)(
    'retains the server title on %s receipts when the catalog changes',
    async (billingPeriod, periodDays, amountToman) => {
      fixture.realCatalog = true;
      expectedGatewayAmount = verifyResponseAmount = amountToman * 10;
      const file = join(tmpdir(), `pt-catalog-${randomUUID()}.json`);
      const pricing = (title: string) =>
        JSON.stringify({ plans: { basic: { title, price: 105000, yearlyPrice: 950000 } } });
      vi.stubEnv('PRICING_STORAGE_PATH', file);
      writeFileSync(file, pricing('پایه آزمایشی'), { flag: 'wx' });
      try {
        const body = {
          planId: 'basic',
          billingPeriod,
          periodDays,
          amountToman,
          planTitle: 'untrusted',
        };
        expect((await checkout(request('/api/subscription/checkout', body))).status).toBe(200);
        const payment = await newestPayment();
        gatewayStatus = 'PAID';
        expect((await refresh(payment.id)).status).toBe(200);
        writeFileSync(file, pricing('پایه جدید'));
        expect((await historyRows())[0]).toMatchObject({
          planId: 'basic',
          planTitle: 'پایه آزمایشی',
          amount: amountToman,
          delivered: true,
        });
        const status = await subscriptionStatus(
          new Request(`${origin}/api/subscription/status`) as NextRequest,
        );
        expect((await status.json()).subscription).toMatchObject({
          planId: 'basic',
          title: 'پایه جدید',
          active: true,
        });
        await query("UPDATE payments SET metadata = metadata - 'planTitle' WHERE id = $1", [
          payment.id,
        ]);
        expect((await historyRows())[0]).not.toHaveProperty('planTitle');
        expect(await deliveryCount()).toBe(1);
      } finally {
        unlinkSync(file);
      }
    },
  );

  it.each([
    ['pack-3', 49000, 30, 3, 3],
    ['basic', 99000, 30, 10, 3],
    ['standard', 199000, 30, 120, 10],
    ['pro', 399000, 30, 500, 30],
    ['team', 999000, 30, 3000, 200],
    ['basic', 890000, 365, 10, 3],
    ['standard', 1790000, 365, 120, 10],
    ['pro', 3590000, 365, 500, 30],
  ] as const)(
    'matches quote, simulated gateway, entitlement, receipt and owner for %s at %i Toman',
    async (planId, amountToman, periodDays, monthlyLimit, dailyLimit) => {
      fixture.realCatalog = true;
      expectedGatewayAmount = amountToman * 10;
      verifyResponseAmount = expectedGatewayAmount;
      const billingPeriod = periodDays === 365 ? 'yearly' : 'monthly';
      const order = { planId, billingPeriod, amountToman, periodDays };
      expect((await checkout(request('/api/subscription/checkout', order))).status).toBe(200);
      expect(sequence).toBe(1);
      const payment = await newestPayment();
      expect(await getPaymentReceipt(payment.id, randomUUID(), start)).toBeUndefined();
      gatewayStatus = 'PAID';
      await Promise.all([refresh(payment.id), refresh(payment.id)]);
      expect(await deliveryCount()).toBe(1);
      const active = await activeSubscription();
      expect(active?.['plan_id']).toBe(planId);
      expect(Number(active?.['expires_at'])).toBe(start + periodDays * 86400_000);
      expect(await getCreditBalance(fixture.userId)).toMatchObject({
        planId,
        monthlyLimit,
        dailyLimit,
        monthlyUsed: 0,
      });
      expect((await historyRows())[0]).toMatchObject({
        amount: amountToman,
        currency: 'TOMAN',
        planId,
        status: 'completed',
        delivered: true,
      });
      expect(await getPaymentReceipt(payment.id, fixture.userId, start)).toMatchObject({
        amount_toman: amountToman,
        plan_id: planId,
        period_days: periodDays,
        delivered: true,
      });
      const otherOwner = randomUUID();
      expect(await getPaymentReceipt(payment.id, otherOwner, start)).toBeUndefined();
      fixture.userId = otherOwner;
      expect(await historyRows()).toEqual([]);
    },
  );

  it('preserves the unexpired signup gift through verified pack purchase, consumption and expiry', async () => {
    await startTrial(fixture.userId);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 1,
      monthlyUsed: 0,
    });
    vi.setSystemTime(start + 1000);
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await deliveryCount()).toBe(1);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      planId: 'pack-3',
      monthlyLimit: 4,
      monthlyUsed: 0,
    });
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('available');
    const mixed = await reserveCredit(fixture.userId, 'lease-agreement');
    expect(mixed.creditsRemaining).toBe(2);
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('pending');
    expect(await cancelReservation(mixed.reservationId, fixture.userId)).toBe(true);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 4,
      monthlyUsed: 0,
    });
    const gift = await reserveCredit(fixture.userId, 'career');
    expect(gift.creditsRemaining).toBe(3);
    expect(await confirmExport(gift.reservationId, fixture.userId)).toBe(true);
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('consumed');
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 4,
      monthlyUsed: 1,
    });
    expect((await checkCredits(fixture.userId, 'career')).retryToken).toBe(gift.reservationId);
    const paid = await reserveCredit(fixture.userId, 'business');
    expect(await confirmExport(paid.reservationId, fixture.userId)).toBe(true);
    vi.setSystemTime(start + 7 * 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 3,
      monthlyUsed: 1,
    });
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('expired');
  });

  it('serializes paid and gifted allocation for two concurrent two-credit exports', async () => {
    await startTrial(fixture.userId);
    vi.setSystemTime(start + 1000);
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    const exports = await Promise.all([
      reserveCredit(fixture.userId, 'lease-agreement'),
      reserveCredit(fixture.userId, 'lease-agreement'),
    ]);
    expect(exports.map((item) => item.creditsRemaining).sort()).toEqual([0, 2]);
    for (const item of exports)
      expect(await confirmExport(item.reservationId, fixture.userId)).toBe(true);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 4,
      monthlyUsed: 4,
    });
    const rows = await query(
      'SELECT export_type,credit_cost FROM export_transactions WHERE user_id=$1 ORDER BY export_type',
      [fixture.userId],
    );
    expect(rows.rows).toEqual([
      { export_type: 'clean', credit_cost: 2 },
      { export_type: 'clean-gift-mixed', credit_cost: 2 },
    ]);
    vi.setSystemTime(start + 7 * 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 3,
      monthlyUsed: 3,
    });
  });

  it('preserves gift provenance during a purchase concurrent with a one-credit export', async () => {
    await startTrial(fixture.userId);
    vi.setSystemTime(start + 1000);
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    const [settled, reservation] = await Promise.all([
      outcome(payment.id),
      reserveCredit(fixture.userId, 'career'),
    ]);
    expect(settled).toBe('confirmed');
    expect(await confirmExport(reservation.reservationId, fixture.userId)).toBe(true);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 4,
      monthlyUsed: 1,
    });
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('consumed');
    expect(await deliveryCount()).toBe(1);
  });

  it('does not restore or extend a consumed gift through pack purchase', async () => {
    await startTrial(fixture.userId);
    const gift = await reserveCredit(fixture.userId, 'career');
    expect(await confirmExport(gift.reservationId, fixture.userId)).toBe(true);
    vi.setSystemTime(start + 1000);
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      planId: 'pack-3',
      monthlyLimit: 4,
      monthlyUsed: 1,
    });
    expect((await getSignupGiftStatus(fixture.userId)).status).toBe('consumed');
    expect(await deliveryCount()).toBe(1);
  });

  it('expires an unspent carried gift without consuming or resetting any paid credit', async () => {
    await startTrial(fixture.userId);
    vi.setSystemTime(start + 1000);
    const payment = await startCheckout();
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      planId: 'pack-3',
      monthlyLimit: 4,
      monthlyUsed: 0,
    });
    vi.setSystemTime(start + 7 * 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      planId: 'pack-3',
      monthlyLimit: 3,
      monthlyUsed: 0,
    });
  });

  it('creates annual Basic 890000 IRT, fulfills 365 days once and keeps monthly credits', async () => {
    setAnnualAmount();
    const concurrent = await Promise.all([annualBuy(), annualBuy()]);
    expect(concurrent.map((r) => r.status).sort()).toEqual([200, 409]);
    const payment = await newestPayment();
    expect((await historyRows())[0]).toMatchObject({
      billingPeriod: 'yearly',
      periodDays: 365,
      status: 'pending',
    });
    fixture.annualEnabled = false;
    gatewayStatus = 'PAID';
    await Promise.all([refresh(payment.id), refresh(payment.id)]);
    expect(await deliveryCount()).toBe(1);
    expect((await activeSubscription())?.['plan_id']).toBe('basic');
    expect(Number((await activeSubscription())?.['expires_at'])).toBe(start + 365 * 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 10,
      dailyLimit: 3,
      planId: 'basic',
    });
    expect((await historyRows())[0]).toMatchObject({
      amount: 890000,
      currency: 'TOMAN',
      planId: 'basic',
      completedAt: start,
      delivered: true,
      periodDays: 365,
      billingPeriod: 'yearly',
      status: 'completed',
    });
    const confirmedRow = (await historyRows())[0];
    expect(confirmedRow).not.toHaveProperty('resumeUrl');
    expect(JSON.stringify(confirmedRow)).not.toContain(payment.gateway_authority);
    expect(await getPaymentReceipt(payment.id, fixture.userId, start)).toMatchObject({
      amount_toman: 890000,
      period_days: 365,
      billing_period: 'yearly',
      delivered: true,
    });
    expect(await getPaymentReceipt(payment.id, randomUUID(), start)).toBeUndefined();
    expect((await annualBuy()).status).toBe(503);
    expect((await buy()).status).toBe(409);
    await query('UPDATE export_credits SET monthly_used = 3, daily_used = 2 WHERE user_id = $1', [
      fixture.userId,
    ]);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyUsed: 3,
      dailyUsed: 2,
      monthlyLimit: 10,
      dailyLimit: 3,
    });
    vi.setSystemTime(start + 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyUsed: 3,
      dailyUsed: 0,
      monthlyLimit: 10,
    });
    vi.setSystemTime(start + 31 * 86400_000);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyUsed: 0,
      dailyUsed: 0,
      monthlyLimit: 10,
    });
  });

  it('renews same annual plan, holds all cross-tier payments while annual coverage remains', async () => {
    const first = await fulfillAnnual();
    expect((await buy()).status).toBe(409);
    expect((await annualBuy('pro', 3590000)).status).toBe(409);
    vi.setSystemTime(start + 86400_000);
    gatewayStatus = 'IN_BANK';
    expect((await annualBuy()).status).toBe(200);
    const second = await newestPayment();
    expect(second.id).not.toBe(first.id);
    gatewayStatus = 'VERIFIED';
    verifyCode = 101;
    expect(await outcome(second.id)).toBe('confirmed');
    expect(Number((await activeSubscription())?.['expires_at'])).toBe(start + 730 * 86400_000);
    expect(await deliveryCount()).toBe(2);
    expect(await getPaymentReceipt(first.id, fixture.userId, Date.now())).toMatchObject({
      period_days: 365,
      delivered: true,
    });
    expect((await buy()).status).toBe(409);
    expect(await getCreditBalance(fixture.userId)).toMatchObject({
      monthlyLimit: 10,
      dailyLimit: 3,
    });
    // Monthly renewal extends 30 days without erasing previous annual coverage.
    vi.setSystemTime(start + 2 * 86400_000);
    setAnnualAmount(99_000);
    expect(
      (await checkout(request('/api/subscription/checkout', { planId: 'basic' }))).status,
    ).toBe(200);
    const third = await newestPayment();
    expect(await outcome(third.id)).toBe('confirmed');
    expect(Number((await activeSubscription())?.['expires_at'])).toBe(start + 760 * 86400_000);
    expect((await buy()).status).toBe(409);
    vi.setSystemTime(start + 731 * 86400_000);
    setAnnualAmount(250);
    expect((await buy()).status).toBe(200);
  });

  it.each(['periodDays', 'planId', 'amountToman', 'annualIntentSignature'] as const)(
    'blocks tampered annual %s before gateway Verify',
    async (field) => {
      setAnnualAmount();
      expect((await annualBuy()).status).toBe(200);
      const payment = await newestPayment();
      await query(
        "UPDATE payments SET metadata = metadata || jsonb_build_object($2::text, 'tampered'::text) WHERE id = $1",
        [payment.id, field],
      );
      gatewayStatus = 'PAID';
      const response = await outcome(payment.id);
      expect(response).not.toBe('confirmed');
      expect(verifyCount).toBe(0);
      expect(inquiryCount).toBe(0);
      expect((await historyRows())[0]).not.toHaveProperty('resumeUrl');
      expect(await deliveryCount()).toBe(0);
      expect((await buy()).status).toBe(409);
    },
  );

  it('preserves an annual pending order on uncertain gateway response and later confirms', async () => {
    setAnnualAmount();
    expect((await annualBuy()).status).toBe(200);
    const payment = await newestPayment();
    gatewayStatus = 'PAID';
    verifyHttp = 429;
    expect(await outcome(payment.id)).toBe('pending');
    expect((await annualBuy()).status).toBe(409);
    expect(await deliveryCount()).toBe(0);
    verifyHttp = 200;
    verifyCode = 101;
    gatewayStatus = 'VERIFIED';
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(await deliveryCount()).toBe(1);
  });

  it('supports historical missing period monthly payments during phase one', async () => {
    fixture.annualEnabled = false;
    const payment = await startCheckout();
    await query("UPDATE payments SET metadata = metadata - 'periodDays' WHERE id = $1", [
      payment.id,
    ]);
    gatewayStatus = 'PAID';
    expect(await outcome(payment.id)).toBe('confirmed');
    expect(Number((await activeSubscription())?.['expires_at'])).toBe(start + 30 * 86400_000);
  });

  it('explicit account recovery clears only FAILED at 30 minutes without starting a new checkout', async () => {
    await startCheckout();
    gatewayStatus = 'FAILED';
    vi.setSystemTime(start + lifetime - 1);
    expect((await buy()).status).toBe(409);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
    });
    expect(inquiryCount).toBe(0);
    vi.setSystemTime(start + lifetime);
    expect((await buy()).status).toBe(409);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: false,
      released: 1,
    });
    expect((await payments())[0]).toMatchObject({
      status: 'failed',
      failure_code: 'ZARINPAL_AUTHORITY_EXPIRED',
    });
    expect(sequence).toBe(1);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: false,
      released: 0,
    });
    expect(inquiryCount).toBe(1);
    const checkouts = await Promise.all([buy(), buy()]);
    expect(checkouts.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(sequence).toBe(2);
  });

  it.each(['PAID', 'VERIFIED', 'IN_BANK', 'unknown'] as const)(
    'keeps %s holds blocked, without verifying or new checkout',
    async (status) => {
      await startCheckout();
      gatewayStatus = status;
      vi.setSystemTime(start + lifetime);
      expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
        awaiting: true,
        released: 0,
      });
      expect((await payments())[0]?.status).toBe('pending');
      expect((await buy()).status).toBe(409);
      expect(verifyCount).toBe(0);
      expect(sequence).toBe(1);
    },
  );

  it.each(['network', 'http', 'timeout', 'invalid'] as const)(
    'keeps gateway %s failure blocked',
    async (mode) => {
      await startCheckout();
      gatewayStatus = 'FAILED';
      inquiryError = mode;
      vi.setSystemTime(start + lifetime);
      expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
        awaiting: true,
        released: 0,
      });
      expect((await payments())[0]?.status).toBe('pending');
      expect((await buy()).status).toBe(409);
    },
  );

  it('observes legacy payment first and does not expire until the fresh 30 minute boundary', async () => {
    const payment = await startCheckout();
    await query("UPDATE payments SET metadata = metadata - 'authorityObservedAt' WHERE id=$1", [
      payment.id,
    ]);
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
      observed: 1,
    });
    vi.setSystemTime(start + lifetime * 2 - 1);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
    });
    expect(inquiryCount).toBe(1);
    vi.setSystemTime(start + lifetime * 2);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: false,
      released: 1,
    });
  });

  it('does not inquire or release mismatched gateway amounts or tenant records', async () => {
    const payment = await startCheckout();
    await query('UPDATE payments SET gateway_amount_irr=2600 WHERE id=$1', [payment.id]);
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    expect(await paymentSession.recoverSubscriptionPaymentHolds(randomUUID())).toMatchObject({
      awaiting: false,
      released: 0,
    });
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
    });
    expect(inquiryCount).toBe(0);
    expect((await payments())[0]?.status).toBe('pending');
  });

  it('finds an old eligible hold beyond the ten history rows', async () => {
    const payment = await startCheckout();
    for (let i = 0; i < 10; i++)
      await query(
        `INSERT INTO payments (id,user_id,amount,currency,method,status,metadata,created_at,gateway_authority,gateway_amount_irr,gateway_name)
      VALUES ($1,$2,250,'TOMAN','zarinpal','pending',$3::jsonb,$4,$5,2500,'zarinpal')`,
        [
          randomUUID(),
          fixture.userId,
          JSON.stringify({
            planId: 'pack-3',
            checkoutReserved: true,
            authorityMode: 'production',
            authorityObservedAt: start + i + 1,
          }),
          start + i + 1,
          randomUUID().replaceAll('-', ''),
        ],
      );
    expect((await historyRows()).some((row: { id: string }) => row.id === payment.id)).toBe(false);
    const page = (value: string) =>
      history(new Request(`${origin}/api/payments/history?page=${value}`) as NextRequest);
    const first = await page('1');
    expect(first.headers.get('cache-control')).toContain('no-store');
    expect(await first.json()).toMatchObject({ page: 1, hasMore: true });
    const second = await page('2');
    expect(await second.json()).toMatchObject({
      page: 2,
      hasMore: false,
      payments: [{ id: payment.id, status: 'pending' }],
    });
    for (const bad of ['0', '-1', '1.2', 'abc', '9007199254740991'])
      expect((await page(bad)).status).toBe(400);
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 1,
    });
    expect((await payments()).find((row) => row.id === payment.id)?.failure_code).toBe(
      'ZARINPAL_AUTHORITY_EXPIRED',
    );
    expect(inquiryCount).toBe(1);
  });

  it('does not let a second click replay inquiry and does not block another account recovery', async () => {
    const payment = await startCheckout();
    const otherId = randomUUID();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      otherId,
      `${otherId}@example.invalid`,
      'fixture',
      start,
    ]);
    const otherAuthority = randomUUID().replaceAll('-', '');
    await query(
      `INSERT INTO payments (id,user_id,amount,currency,method,status,metadata,created_at,gateway_authority,gateway_amount_irr,gateway_name)
      VALUES ($1,$2,250,'TOMAN','zarinpal','pending',$3::jsonb,$4,$5,2500,'zarinpal')`,
      [
        randomUUID(),
        otherId,
        JSON.stringify({
          planId: 'pack-3',
          checkoutReserved: true,
          authorityMode: 'production',
          authorityObservedAt: start,
        }),
        start,
        otherAuthority,
      ],
    );
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    let entered!: () => void;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    inquiryGate = { authority: payment.gateway_authority, entered, release: gate };
    const first = paymentSession.recoverSubscriptionPaymentHolds(fixture.userId);
    await waiting;
    try {
      expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
        busy: true,
      });
      expect(await paymentSession.recoverSubscriptionPaymentHolds(otherId)).toMatchObject({
        awaiting: false,
        released: 1,
      });
      expect((await buy()).status).toBe(409);
    } finally {
      release();
    }
    expect(await first).toMatchObject({ awaiting: false, released: 1 });
    expect(inquiryCount).toBe(2);
    expect(sequence).toBe(1);
  }, 15000);
  it('real recovery route never processes a payment specified by a different tenant in the body', async () => {
    const old = await startCheckout();
    const owner = fixture.userId;
    const foreign = randomUUID();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      foreign,
      `${foreign}@example.invalid`,
      'fixture',
      start,
    ]);
    fixture.userId = foreign;
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    const response = await recovery(
      request('/api/subscription/recovery', { userId: owner, paymentId: old.id }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ awaiting: false, released: 0 });
    expect(inquiryCount).toBe(0);
    fixture.userId = owner;
    expect((await payments())[0]?.status).toBe('pending');
    const own = await recovery(request('/api/subscription/recovery', {}));
    expect(await own.json()).toMatchObject({ awaiting: false, released: 1 });
    expect(inquiryCount).toBe(1);
    expect(sequence).toBe(1);
  });

  it('completed but unfulfilled payment remains blocked without inquiry or verification', async () => {
    const old = await startCheckout();
    await query("UPDATE payments SET status='completed',completed_at=$1 WHERE id=$2", [
      start,
      old.id,
    ]);
    vi.setSystemTime(start + lifetime);
    gatewayStatus = 'FAILED';
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
    });
    expect(inquiryCount).toBe(0);
    expect(verifyCount).toBe(0);
    expect((await payments())[0]?.status).toBe('completed');
    expect((await historyRows())[0]).toMatchObject({
      id: old.id,
      status: 'completed',
      delivered: false,
      planId: 'pack-3',
      completedAt: start,
    });
    expect((await buy()).status).toBe(409);
  });
  it('limits recovery to two inquiries per attempt and leaves further holds blocked', async () => {
    await startCheckout();
    for (let i = 0; i < 2; i++)
      await query(
        `INSERT INTO payments (id,user_id,amount,currency,method,status,metadata,created_at,gateway_authority,gateway_amount_irr,gateway_name)
      VALUES ($1,$2,250,'TOMAN','zarinpal','pending',$3::jsonb,$4,$5,2500,'zarinpal')`,
        [
          randomUUID(),
          fixture.userId,
          JSON.stringify({
            planId: 'pack-3',
            checkoutReserved: true,
            authorityMode: 'production',
            authorityObservedAt: start,
          }),
          start + i + 1,
          randomUUID().replaceAll('-', ''),
        ],
      );
    vi.setSystemTime(start + lifetime + 10);
    gatewayStatus = 'FAILED';
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      checked: 2,
      released: 2,
    });
    expect(inquiryCount).toBe(2);
    expect((await buy()).status).toBe(409);
    expect(sequence).toBe(1);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: false,
      checked: 1,
      released: 1,
    });
    expect(inquiryCount).toBe(3);
    expect(sequence).toBe(1);
  });

  it('reversed inquiry does not clear hold or alter the prior record in bulk recovery', async () => {
    await startCheckout();
    gatewayStatus = 'REVERSED';
    vi.setSystemTime(start + lifetime);
    expect(await paymentSession.recoverSubscriptionPaymentHolds(fixture.userId)).toMatchObject({
      awaiting: true,
      released: 0,
    });
    expect((await payments())[0]?.status).toBe('pending');
    expect((await buy()).status).toBe(409);
    expect(verifyCount).toBe(0);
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
      inquiryCount = 0;
      inquiryGate = undefined;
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
