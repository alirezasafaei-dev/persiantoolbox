import { query } from '@/lib/server/db';

// Older deliveries can have a direct subscription-to-payment link only. An
// unrelated subscription for the same account and plan is not delivery evidence.
const matchingSubscriptionDelivery = `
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
};

export async function getPaymentReceipt(
  paymentId: string,
  userId: string,
  now: number,
): Promise<PaymentReceipt | undefined> {
  const { rows } = await query<PaymentReceipt>(
    `SELECT p.id, p.status, p.metadata->>'planId' AS plan_id,
            delivery.delivered, delivery.active
     FROM payments p
     CROSS JOIN LATERAL (
       SELECT COUNT(*) > 0 AS delivered,
              COALESCE(BOOL_OR(s.status = 'active' AND s.expires_at > $3), false) AS active
       FROM subscriptions s
       WHERE ${matchingSubscriptionDelivery}
     ) delivery
     WHERE p.id = $1 AND p.user_id = $2`,
    [paymentId, userId, now],
  );
  return rows[0];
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
