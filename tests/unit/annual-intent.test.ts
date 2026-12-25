import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  annualIntentSignature,
  assertAnnualIntent,
  hasAnnualIntent,
  ANNUAL_INTENT_SOURCE,
} from '@/lib/payments/annual-intent';
const payment = {
  id: 'synthetic-payment',
  userId: 'synthetic-user',
  amountToman: 890000,
  gatewayAmountRial: 8900000,
  authority: 'syntheticAuthority',
  currency: 'TOMAN',
  method: 'zarinpal',
};
const data = {
  planId: 'basic',
  billingPeriod: 'yearly',
  periodDays: 365,
  priceSource: ANNUAL_INTENT_SOURCE,
  amountToman: payment.amountToman,
  gatewayAmountRial: payment.gatewayAmountRial,
  gatewayAuthority: payment.authority,
  authorityObservedAt: 1797033600000,
  authorityMode: 'production',
};
beforeEach(() => vi.stubEnv('EXPORT_TOKEN_SECRET', 'fixture-signature-not-a-real-secret'));
afterEach(() => {
  vi.unstubAllEnvs();
});
it('binds a signed annual order to its payment identity and owner', () => {
  const metadata = { ...data, annualIntentSignature: annualIntentSignature(payment, data) };
  expect(() => assertAnnualIntent(payment, metadata)).not.toThrow();
  for (const override of [
    { id: 'other-payment' },
    { userId: 'other-user' },
    { amountToman: 99000 },
    { gatewayAmountRial: 990000 },
    { authority: 'otherAuthority' },
    { currency: 'IRR' },
    { method: 'wallet' },
  ]) {
    expect(() => assertAnnualIntent({ ...payment, ...override }, metadata)).toThrow();
  }
});
it('rejects coordinated modifications of persisted amount or authority even if duplicate fields agree', () => {
  const metadata = { ...data, annualIntentSignature: annualIntentSignature(payment, data) };
  expect(() =>
    assertAnnualIntent(
      { ...payment, amountToman: 99000, gatewayAmountRial: 990000 },
      { ...metadata, amountToman: 99000, gatewayAmountRial: 990000 },
    ),
  ).toThrow();
  expect(() =>
    assertAnnualIntent(
      { ...payment, authority: 'otherAuthority' },
      { ...metadata, gatewayAuthority: 'otherAuthority' },
    ),
  ).toThrow();
});
it('does not interpret a stripped annual signature as a legacy monthly order', () => {
  expect(hasAnnualIntent({ ...data, periodDays: 30 })).toBe(true);
  expect(() => assertAnnualIntent(payment, data)).toThrow();
  expect(hasAnnualIntent({ planId: 'basic', periodDays: 30 })).toBe(false);
  expect(hasAnnualIntent({ planId: 'basic' })).toBe(false);
});
