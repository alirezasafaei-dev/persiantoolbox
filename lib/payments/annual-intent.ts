import { createHmac, timingSafeEqual } from 'node:crypto';

export const ANNUAL_PERIOD_DAYS = 365;
export const ANNUAL_PLAN_IDS = ['basic', 'standard', 'pro'] as const;
export const ANNUAL_INTENT_SOURCE = 'server-pricing-annual-v1';

export function isAnnualPlan(id: unknown): id is (typeof ANNUAL_PLAN_IDS)[number] {
  return ANNUAL_PLAN_IDS.some((plan) => plan === id);
}

type AnnualPayment = {
  id: string;
  userId: string;
  amountToman: number;
  gatewayAmountRial: number;
  authority: string;
  currency: string;
  method: string;
};

export function ensureAnnualSigningAvailable(): string {
  const secret = process.env['EXPORT_TOKEN_SECRET'] ?? process.env['NEXTAUTH_SECRET'];
  if (!secret) {
    throw new Error('ANNUAL_SIGNING_UNAVAILABLE');
  }
  return secret;
}

export function annualIntentSignature(
  payment: AnnualPayment,
  metadata: Record<string, unknown>,
): string {
  if (
    !isAnnualPlan(metadata['planId']) ||
    metadata['priceSource'] !== ANNUAL_INTENT_SOURCE ||
    metadata['billingPeriod'] !== 'yearly' ||
    metadata['periodDays'] !== ANNUAL_PERIOD_DAYS ||
    metadata['amountToman'] !== payment.amountToman ||
    metadata['gatewayAmountRial'] !== payment.gatewayAmountRial ||
    metadata['gatewayAuthority'] !== payment.authority ||
    !Number.isSafeInteger(metadata['authorityObservedAt']) ||
    Number(metadata['authorityObservedAt']) <= 0 ||
    !['production', 'sandbox', 'mock'].includes(String(metadata['authorityMode'])) ||
    !Number.isSafeInteger(payment.amountToman) ||
    payment.amountToman <= 0 ||
    !Number.isSafeInteger(payment.gatewayAmountRial) ||
    payment.gatewayAmountRial !== payment.amountToman * 10 ||
    payment.currency !== 'TOMAN' ||
    payment.method !== 'zarinpal' ||
    !payment.authority
  ) {
    throw new Error('INVALID_ANNUAL_PAYMENT_INTENT');
  }
  const snapshot = JSON.stringify([
    1,
    payment.id,
    payment.userId,
    metadata['planId'],
    metadata['billingPeriod'],
    metadata['periodDays'],
    payment.amountToman,
    payment.gatewayAmountRial,
    payment.authority,
    payment.currency,
    payment.method,
    metadata['authorityObservedAt'],
    metadata['authorityMode'],
  ]);
  return createHmac('sha256', ensureAnnualSigningAvailable())
    .update('persiantoolbox/subscription-intent/v1\0')
    .update(snapshot)
    .digest('hex');
}

export function hasAnnualIntent(metadata: Record<string, unknown> | undefined): boolean {
  return (
    !!metadata &&
    (metadata['priceSource'] === ANNUAL_INTENT_SOURCE ||
      metadata['billingPeriod'] === 'yearly' ||
      'annualIntentSignature' in metadata ||
      Number(metadata['periodDays']) === ANNUAL_PERIOD_DAYS)
  );
}

export function assertAnnualIntent(
  payment: AnnualPayment,
  metadata: Record<string, unknown>,
): void {
  const signature = metadata['annualIntentSignature'];
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) {
    throw new Error('INVALID_ANNUAL_PAYMENT_INTENT');
  }
  const expected = annualIntentSignature(payment, metadata);
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    throw new Error('INVALID_ANNUAL_PAYMENT_INTENT');
  }
}
