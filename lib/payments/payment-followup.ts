import { query } from '@/lib/server/db';

// Older deliveries can have a direct subscription-to-payment link only. An
// unrelated subscription for the same account and plan is not delivery evidence.
export const matchingSubscriptionDelivery = `
  s.user_id = p.user_id AND s.plan_id = p.metadata->>'planId'
  AND (
    s.payment_id = p.id OR EXISTS (
      SELECT 1 FROM payment_fulfillments f
      WHERE f.payment_id = p.id AND f.subscription_id = s.id
    )
  )
`;

type PaymentReceipt = {
  id: string;
  status: string;
  plan_id: string | null;
  delivered: boolean;
  active: boolean;
  amount_toman: number;
  billing_period: string | null;
  period_days: number | null;
};

export async function getPaymentReceipt(
  paymentId: string,
  userId: string,
  now: number,
): Promise<PaymentReceipt | undefined> {
  const { rows } = await query<PaymentReceipt>(
    `SELECT p.id, p.status, p.metadata->>'planId' AS plan_id,
            delivery.delivered, delivery.active,
            p.amount AS amount_toman,
            f.metadata->>'billingPeriod' AS billing_period,
            CASE WHEN f.metadata->>'periodDays' IN ('30','365') THEN (f.metadata->>'periodDays')::int ELSE NULL END AS period_days
     FROM payments p
     CROSS JOIN LATERAL (
       SELECT COUNT(*) > 0 AS delivered,
              COALESCE(BOOL_OR(s.status = 'active' AND s.expires_at > $3), false) AS active
       FROM subscriptions s
       WHERE ${matchingSubscriptionDelivery}
     ) delivery
     LEFT JOIN payment_fulfillments f ON f.payment_id = p.id
     WHERE p.id = $1 AND p.user_id = $2`,
    [paymentId, userId, now],
  );
  const receipt = rows[0];
  return receipt ? { ...receipt, amount_toman: Number(receipt.amount_toman) } : undefined;
}

export async function hasPaymentAwaitingFulfillment(
  userId: string,
  read: typeof query = query,
): Promise<boolean> {
  const result = await read<{ awaiting: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM payments p
       WHERE p.user_id = $1 AND (
         p.status = 'reconciliation_required' OR
         (p.status = 'pending' AND (p.gateway_authority IS NOT NULL OR p.gateway_ref_id IS NOT NULL OR
           p.metadata ? 'gatewayAuthority' OR p.metadata ? 'gatewayRef' OR p.metadata ? 'checkoutReserved')) OR
         (p.status = 'failed' AND p.failure_code = 'GATEWAY_FAILED' AND p.method = 'zarinpal' AND
           (p.gateway_authority IS NOT NULL OR p.metadata ? 'gatewayAuthority' OR p.metadata ? 'gatewayRef')) OR
         (p.status = 'completed' AND p.metadata->>'planId' IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM subscriptions s
           WHERE ${matchingSubscriptionDelivery}
         ))
       )
     ) AS awaiting`,
    [userId],
  );
  const awaiting = result.rows[0]?.awaiting;
  if (typeof awaiting !== 'boolean') {
    throw new Error('INVALID_FULFILLMENT_STATUS');
  }
  return awaiting;
}
