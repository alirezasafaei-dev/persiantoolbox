import type { query } from '@/lib/server/db';

// The caller holds the owner row lock, so checkout and fulfillment share the
// same decision. Ledger coverage survives same-plan renewals and payment_id changes.
export async function assertPlanChangeAllowed(
  read: typeof query,
  userId: string,
  requestedPlan: string,
  annual: boolean,
  now: number,
): Promise<void> {
  const { rows } = await read<{ blocked: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM subscriptions s
       WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > $3
         AND s.plan_id <> 'trial' AND s.plan_id <> $2 AND ($4 OR EXISTS (
           SELECT 1 FROM payment_fulfillments f
           JOIN payments p ON p.id = f.payment_id
           WHERE f.subscription_id = s.id AND p.user_id = s.user_id
             AND f.metadata->>'billingPeriod' = 'yearly'
             AND CASE WHEN jsonb_typeof(f.metadata->'coverageEndAt') = 'number'
               THEN (f.metadata->>'coverageEndAt')::numeric > $3::numeric ELSE true END
         ))
     ) AS blocked`,
    [userId, requestedPlan, now, annual],
  );
  if (typeof rows[0]?.blocked !== 'boolean') {
    throw new Error('PAYMENT_STATUS_UNAVAILABLE');
  }
  if (rows[0].blocked) {
    throw new Error('ACTIVE_PLAN_CHANGE_BLOCKED');
  }
}
