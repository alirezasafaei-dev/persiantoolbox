import { query } from '@/lib/server/db';

export async function hasPaymentAwaitingFulfillment(userId: string): Promise<boolean> {
  const result = await query<{ awaiting: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM payments p
       WHERE p.user_id = $1 AND (
         p.status = 'reconciliation_required' OR
         (p.status = 'completed' AND p.metadata->>'planId' IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM payment_fulfillments f
           JOIN subscriptions s ON s.id = f.subscription_id AND s.user_id = p.user_id
             AND s.plan_id = p.metadata->>'planId'
           WHERE f.payment_id = p.id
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
