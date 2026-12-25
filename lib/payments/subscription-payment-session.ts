import {
  getPaymentAdapter,
  getPaymentById,
  normalizeZarinpalAuthority,
  tomanToRial,
} from '@/lib/payments/payment-integration';
import { assertAnnualIntent, hasAnnualIntent } from '@/lib/payments/annual-intent';
import { verifyPaymentCallback } from '@/lib/payments/payment-verification';
import { query, withTransaction } from '@/lib/server/db';
import { hasPaymentAwaitingFulfillment } from '@/lib/payments/payment-followup';

const AUTHORITY_LIFETIME_MS = 30 * 60 * 1000;

type Payment = NonNullable<Awaited<ReturnType<typeof getPaymentById>>>;

function paymentAuthority(payment: Payment): string | undefined {
  const metadata = payment.metadata;
  const values = [
    payment.gatewayAuthority,
    metadata?.['gatewayAuthority'],
    metadata?.['gatewayRef'],
  ].filter((value) => value !== undefined);
  const authority = values[0];
  if (typeof authority !== 'string') {
    return undefined;
  }
  const normalized = normalizeZarinpalAuthority(authority);
  if (!/^[a-zA-Z0-9]{8,64}$/.test(normalized)) {
    return undefined;
  }
  return values.every(
    (value) => typeof value === 'string' && normalizeZarinpalAuthority(value) === normalized,
  )
    ? normalized
    : undefined;
}

function productionExpiry(metadata: Payment['metadata'], now: number): number | undefined {
  const observed = metadata?.['authorityObservedAt'];
  if (
    metadata?.['authorityMode'] !== 'production' ||
    typeof observed !== 'number' ||
    !Number.isSafeInteger(observed) ||
    observed <= 0 ||
    observed > now
  ) {
    return undefined;
  }
  return observed + AUTHORITY_LIFETIME_MS;
}

export function productionPaymentResume(
  authority: string | null,
  metadata: Payment['metadata'],
  now: number,
) {
  const expiresAt = productionExpiry(metadata, now);
  if (
    metadata?.['authorityObservedByInquiry'] ||
    !expiresAt ||
    expiresAt <= now ||
    !authority ||
    process.env['ZARINPAL_MODE'] === 'sandbox' ||
    !/^[a-zA-Z0-9]{8,64}$/.test(authority)
  ) {
    return undefined;
  }
  if (
    metadata?.['gatewayAuthority'] !== authority ||
    metadata?.['gatewayRef'] !== `zarinpal_${authority}`
  ) {
    return undefined;
  }
  return { expiresAt, resumeUrl: `https://payment.zarinpal.com/pg/StartPay/${authority}` };
}

export async function refreshSubscriptionPayment(
  payment: Payment,
  options: { expiryOnly?: boolean; read?: typeof query } = {},
) {
  const read = options.read ?? query;
  const historicalFailure = payment.status === 'failed' && payment.failureCode === 'GATEWAY_FAILED';
  if (payment.status !== 'pending' && payment.status !== 'completed' && !historicalFailure) {
    return 'review';
  }
  const authority = paymentAuthority(payment);
  const metadata = payment.metadata;
  const planId = metadata?.['planId'];
  if (
    !authority ||
    payment.method !== 'zarinpal' ||
    (payment.gatewayName ?? 'zarinpal') !== 'zarinpal' ||
    payment.currency !== 'TOMAN' ||
    metadata === undefined ||
    typeof planId !== 'string' ||
    planId.length === 0
  ) {
    return 'review';
  }

  let amountIrr: number;
  try {
    amountIrr = tomanToRial(payment.amount);
  } catch {
    return 'review';
  }
  if (
    (payment.gatewayAmountIrr !== undefined && payment.gatewayAmountIrr !== amountIrr) ||
    (metadata['gatewayAmountRial'] !== undefined && metadata['gatewayAmountRial'] !== amountIrr) ||
    (metadata['amountToman'] !== undefined && metadata['amountToman'] !== payment.amount)
  ) {
    return 'review';
  }

  if (hasAnnualIntent(metadata)) {
    try {
      assertAnnualIntent(
        {
          id: payment.id,
          userId: payment.userId,
          amountToman: payment.amount,
          gatewayAmountRial: payment.gatewayAmountIrr ?? 0,
          authority,
          currency: payment.currency,
          method: payment.method,
        },
        metadata,
      );
    } catch {
      return 'review';
    }
  }
  const now = Date.now();
  const expiresAt = productionExpiry(metadata, now);
  const environment = process.env['ZARINPAL_MODE'] === 'sandbox' ? 'sandbox' : 'production';
  if (metadata['authorityMode'] && metadata['authorityMode'] !== environment) {
    return 'review';
  }

  if (payment.status === 'completed') {
    if (options.expiryOnly) {
      return 'review';
    }
    const result = await verifyPaymentCallback(authority, { Status: 'OK' }, undefined, payment);
    return result.success ? 'confirmed' : 'review';
  }

  let status;
  try {
    status = await getPaymentAdapter().inquirePayment?.(authority);
  } catch {
    return 'pending';
  }

  if (status === 'PAID' || status === 'VERIFIED') {
    // Account-wide recovery never verifies or delivers a purchase. The existing
    // individual receipt confirmation remains the explicit fulfillment path.
    if (options.expiryOnly) {
      return 'paid_review';
    }
    if (historicalFailure) {
      // The old application could fail a row on an inconclusive Verify. Move
      // back to pending, then require a fresh Verify to grant any entitlement.
      const reopened = await read(
        `UPDATE payments SET status = 'pending', failure_code = NULL, failure_message = NULL
         WHERE id = $1 AND user_id = $2 AND status = 'failed' AND failure_code = 'GATEWAY_FAILED'
           AND gateway_authority IS NOT DISTINCT FROM $3 AND amount = $4 AND metadata = $5::jsonb`,
        [
          payment.id,
          payment.userId,
          payment.gatewayAuthority ?? null,
          payment.amount,
          JSON.stringify(metadata),
        ],
      );
      if (reopened.rowCount !== 1) {
        return 'pending';
      }
    }
    const result = await verifyPaymentCallback(authority, { Status: 'OK' }, undefined, payment);
    if (result.success) {
      return 'confirmed';
    }
    return result.payment?.status === 'reconciliation_required' ? 'review' : 'pending';
  }

  if (
    (status === 'IN_BANK' || status === 'FAILED') &&
    !expiresAt &&
    metadata['authorityObservedAt'] === undefined &&
    environment === 'production' &&
    payment.gatewayAuthority === authority &&
    payment.gatewayAmountIrr === amountIrr &&
    !payment.gatewayRefId &&
    Date.parse(payment.createdAt) > 0 &&
    Date.parse(payment.createdAt) <= now
  ) {
    // A successful same-Authority inquiry establishes it already existed at
    // this observation. Use that upper bound for legacy rows, then re-inquire.
    const observation = await read(
      `UPDATE payments SET metadata = metadata || $1::jsonb
       WHERE id = $2 AND user_id = $3 AND status = $4 AND gateway_authority = $5
         AND gateway_ref_id IS NULL AND amount = $6 AND metadata = $7::jsonb`,
      [
        JSON.stringify({
          authorityObservedAt: now,
          authorityMode: 'production',
          authorityObservedByInquiry: true,
        }),
        payment.id,
        payment.userId,
        payment.status,
        authority,
        payment.amount,
        JSON.stringify(metadata),
      ],
    );
    return observation.rowCount === 1 ? 'legacy_observed' : 'review';
  }
  if (status === 'FAILED' && expiresAt && now < expiresAt) {
    return 'pending';
  }
  if (status !== 'REVERSED' && status !== 'FAILED') {
    return expiresAt && now < expiresAt ? 'pending' : 'review';
  }

  const reversed = status === 'REVERSED';
  if (options.expiryOnly && reversed) {
    return 'review';
  }
  if (
    !reversed &&
    (!expiresAt ||
      payment.gatewayAuthority !== authority ||
      payment.gatewayAmountIrr !== amountIrr ||
      payment.gatewayRefId)
  ) {
    return 'review';
  }

  // An atomic compare-and-set leaves a concurrent successful verification intact.
  const result = await read(
    `UPDATE payments SET status = $1, failure_code = $2, failure_message = NULL
     WHERE id = $3 AND user_id = $4 AND status = $10 AND failure_code IS NOT DISTINCT FROM $11
       AND gateway_authority IS NOT DISTINCT FROM $5
       AND gateway_ref_id IS NOT DISTINCT FROM $6
       AND gateway_amount_irr IS NOT DISTINCT FROM $7
       AND amount = $8 AND metadata = $9::jsonb`,
    [
      reversed ? 'reconciliation_required' : 'failed',
      reversed ? 'ZARINPAL_REVERSED' : 'ZARINPAL_AUTHORITY_EXPIRED',
      payment.id,
      payment.userId,
      payment.gatewayAuthority ?? null,
      payment.gatewayRefId ?? null,
      payment.gatewayAmountIrr ?? null,
      payment.amount,
      JSON.stringify(metadata),
      payment.status,
      payment.failureCode ?? null,
    ],
  );
  return !reversed && result.rowCount === 1 ? 'expired' : 'review';
}

// One bounded, user-initiated recovery attempt. An account-scoped transaction
// advisory lock prevents overlapping bulk queries across app instances. Every
// DB operation uses this transaction's connection; no nested pool acquisition.
// New checkout remains independently guarded by the existing payment hold.
export async function recoverSubscriptionPaymentHolds(userId: string) {
  return withTransaction(async (read) => {
    const lock = await read<{ locked: boolean }>(
      `SELECT pg_try_advisory_xact_lock(hashtextextended($1::text, 0)) AS locked`,
      [`subscription-recovery:${userId}`],
    );
    if (lock.rows[0]?.locked !== true) {
      return { busy: true, awaiting: true, checked: 0, released: 0, observed: 0, paidReview: 0 };
    }
    const now = Date.now();
    // Oldest first, independent of the ten-row account history display. The
    // canonical authority must be present; incomplete reservations are held.
    const candidates = await read<{ id: string }>(
      `SELECT id FROM payments WHERE user_id = $1 AND method = 'zarinpal'
       AND gateway_authority IS NOT NULL AND gateway_ref_id IS NULL
       AND created_at <= $2 AND (status = 'pending' OR (status = 'failed' AND failure_code = 'GATEWAY_FAILED'))
       ORDER BY created_at ASC, id ASC LIMIT 12`,
      [userId, now - AUTHORITY_LIFETIME_MS],
    );
    let checked = 0;
    let released = 0;
    let observed = 0;
    let paidReview = 0;
    // At most two provider inquiries, each subject to the adapter's 10s timeout.
    for (const candidate of candidates.rows) {
      const payment = await getPaymentById(candidate.id, read);
      if (!payment || payment.userId !== userId) {
        continue;
      }
      const expiry = productionExpiry(payment.metadata, now);
      if (
        (expiry !== undefined && expiry > now) ||
        (expiry === undefined && payment.metadata?.['authorityObservedAt'] !== undefined)
      ) {
        continue;
      }
      if (checked >= 2) {
        break;
      }
      checked++;
      const outcome = await refreshSubscriptionPayment(payment, { expiryOnly: true, read });
      if (outcome === 'expired') {
        released++;
      }
      if (outcome === 'legacy_observed') {
        observed++;
      }
      if (outcome === 'paid_review') {
        paidReview++;
      }
    }
    const awaiting = await hasPaymentAwaitingFulfillment(userId, read);
    return { busy: false, awaiting, checked, released, observed, paidReview };
  });
}
