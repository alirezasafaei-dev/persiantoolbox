/**
 * Export Credit Metering — PersianToolbox
 *
 * Server-side credit checking, deduction, retry window, daily/monthly limits.
 * Privacy: only stores product type + user ID + timestamp. Never stores document content.
 */

import { randomUUID } from 'node:crypto';
import { query, withTransaction } from '@/lib/server/db';
import { getPlanById, RETRY_WINDOW_MINUTES, type CreditPlanId } from '@/lib/pricing/exportCredits';
import { getCleanExportCreditCost } from '@/lib/export-products';
import { getTehranCreditPeriods } from '@/lib/server/tehran-credit-period';

type CreditBalanceRow = {
  user_id: string;
  plan_id: string;
  monthly_used: number;
  monthly_limit: number;
  daily_used: number;
  daily_limit: number;
  monthly_reset_at: number;
  daily_reset_at: number;
};

type ActiveSubscription = {
  id: string;
  plan_id: CreditPlanId | 'trial';
  started_at: string | number;
  expires_at: string | number;
};

function isOneTimeGrant(planId: string): boolean {
  return planId === 'trial' || planId === 'pack-3';
}

async function activeSubscription(q: typeof query, userId: string, now: number) {
  const result = await q<ActiveSubscription>(
    `SELECT id, plan_id, started_at, expires_at FROM subscriptions
      WHERE user_id = $1 AND status = 'active' AND started_at <= $2 AND expires_at > $2
      ORDER BY (plan_id = 'trial') ASC, expires_at DESC LIMIT 1`,
    [userId, now],
  );
  return result.rows[0];
}

// Gift entitlement is independent of a paid plan. The existing transaction
// ledger carries its provenance; a mixed two-credit export uses one gift and
// one paid credit in a single reservation, so settlement remains atomic.
const GIFT_MIXED_EXPORT = 'clean-gift-mixed';

type SignupGiftUsage = { used: boolean; confirmed: boolean; expiresAt: number };

export async function readActiveSignupGift(
  q: typeof query,
  userId: string,
  now: number,
): Promise<SignupGiftUsage | undefined> {
  const result = await q<{ expires_at: string | number; used: boolean; confirmed: boolean }>(
    `SELECT s.expires_at, usage.used, usage.confirmed
       FROM subscriptions s
       CROSS JOIN LATERAL (
         SELECT COUNT(*) > 0 AS used,
                COALESCE(BOOL_OR(t.status = 'confirmed'), false) AS confirmed
         FROM export_transactions t
         WHERE t.user_id = s.user_id::text AND t.status IN ('reserved', 'confirmed')
           AND t.created_at >= s.started_at AND t.created_at < s.expires_at AND t.created_at <= $2
           AND (t.export_type IN ('clean-trial', 'clean-gift-mixed') OR
             (t.export_type = 'clean' AND NOT EXISTS (
                SELECT 1 FROM subscriptions p WHERE p.user_id = s.user_id
                  AND p.plan_id <> 'trial' AND p.started_at <= t.created_at
             )))
       ) usage
       WHERE s.user_id = $1 AND s.plan_id = 'trial' AND s.status = 'active'
         AND s.started_at <= $2 AND s.expires_at > $2
       ORDER BY s.started_at ASC LIMIT 1`,
    [userId, now],
  );
  const row = result.rows[0];
  if (!row || typeof row.used !== 'boolean' || typeof row.confirmed !== 'boolean') {
    return undefined;
  }
  const expiresAt = Number(row.expires_at);
  return Number.isSafeInteger(expiresAt) && expiresAt > now
    ? { used: row.used, confirmed: row.confirmed, expiresAt }
    : undefined;
}

function withCarriedGift(
  balance: CreditBalanceRow,
  gift: SignupGiftUsage | undefined,
): CreditBalanceRow {
  return gift
    ? {
        ...balance,
        monthly_limit: balance.monthly_limit + 1,
        monthly_used: balance.monthly_used + (gift.used ? 1 : 0),
      }
    : balance;
}

// Renewing the same plan extends a single subscription row. Only a settled,
// delivered coverage interval can move the start of the active pack forward.
async function grantStart(
  q: typeof query,
  userId: string,
  subscription: ActiveSubscription,
  now: number,
): Promise<number> {
  const start = Number(subscription.started_at);
  if (!Number.isSafeInteger(start) || start <= 0 || start > now) {
    throw new Error('Credit period unavailable');
  }
  if (subscription.plan_id === 'trial') {
    return start;
  }
  const result = await q<{ coverage_start: string | null }>(
    `WITH delivered AS (
       SELECT CASE WHEN jsonb_typeof(f.metadata->'coverageStartAt') = 'number'
                   THEN (f.metadata->>'coverageStartAt')::numeric END AS begins,
              CASE WHEN jsonb_typeof(f.metadata->'coverageEndAt') = 'number'
                   THEN (f.metadata->>'coverageEndAt')::numeric END AS ends
       FROM payment_fulfillments f JOIN payments p ON p.id = f.payment_id
       WHERE f.subscription_id = $1 AND p.user_id = $2 AND p.status = 'completed'
         AND f.fulfillment_type = 'subscription' AND f.metadata->>'planId' = 'pack-3'
         AND p.metadata->>'planId' = 'pack-3'
     )
     SELECT max(begins) AS coverage_start FROM delivered
     WHERE begins >= $3 AND begins <= $4 AND ends > $4 AND ends <= $5
       AND begins = trunc(begins) AND ends = trunc(ends)`,
    [subscription.id, userId, start, now, subscription.expires_at],
  );
  return Number(result.rows[0]?.coverage_start ?? start);
}

type CreditTransactionRow = {
  id: string;
  user_id: string;
  product: string;
  credit_cost: number;
  export_type?: string;
  status: string;
  created_at: number;
};

export type CreditCheckResult = {
  allowed: boolean;
  creditsRemaining: number;
  monthlyUsed: number;
  monthlyLimit: number;
  dailyUsed: number;
  dailyLimit: number;
  retryToken?: string;
  inProgress?: boolean;
  error?: string;
  upgradeUrl?: string;
};

function nowMs(): number {
  return Date.now();
}

function getPlanLimits(planId: CreditPlanId | 'trial'): {
  monthlyLimit: number;
  dailyLimit: number;
} {
  if (planId === 'trial') {
    return { monthlyLimit: 1, dailyLimit: 1 };
  }
  const plan = getPlanById(planId);
  if (!plan) {
    return { monthlyLimit: 0, dailyLimit: 0 };
  }
  return { monthlyLimit: plan.monthlyCredits, dailyLimit: plan.dailyLimit };
}

async function getLockedBalance(
  q: typeof query,
  userId: string,
  planId: CreditPlanId | 'trial',
  initialNow: number,
  subscription?: ActiveSubscription,
): Promise<{ balance: CreditBalanceRow; sampledAt: number }> {
  const { monthlyLimit, dailyLimit } = getPlanLimits(planId);
  const { dayStart: initialDay, monthStart: initialMonth } = getTehranCreditPeriods(initialNow);
  const read = () =>
    q<CreditBalanceRow & { updated_at: string | number }>(
      `SELECT user_id, plan_id, monthly_used, monthly_limit, daily_used, daily_limit,
            monthly_reset_at, daily_reset_at, updated_at
     FROM export_credits WHERE user_id = $1 FOR UPDATE`,
      [userId],
    );
  let row = (await read()).rows[0];
  const hadBalance = Boolean(row);
  if (!row) {
    // The unique user_id constraint serializes first use even without an existing row.
    await q(
      `INSERT INTO export_credits (id,user_id,plan_id,monthly_used,monthly_limit,daily_used,daily_limit,
             monthly_reset_at,daily_reset_at,created_at,updated_at)
       VALUES ($1,$2,$3,0,$4,0,$5,$6,$7,$8,$8) ON CONFLICT (user_id) DO NOTHING`,
      [
        randomUUID(),
        userId,
        planId,
        monthlyLimit,
        dailyLimit,
        initialMonth,
        initialDay,
        initialNow,
      ],
    );
    row = (await read()).rows[0];
  }
  if (!row) {
    throw new Error('Credit balance unavailable');
  }
  // Sample after the row lock: a request waiting across midnight must not
  // reset the newly committed period backward.
  const now = nowMs();
  const { dayStart, monthStart, nextDayStart, nextMonthStart } = getTehranCreditPeriods(now);
  if (
    Number(row.daily_reset_at) >= nextDayStart ||
    Number(row.monthly_reset_at) >= nextMonthStart
  ) {
    throw new Error('Credit period unavailable');
  }
  let periodStart = monthStart;
  let monthlyUsed =
    Number(row.monthly_reset_at) < monthStart || (row.plan_id === 'trial' && planId !== 'trial')
      ? 0
      : row.monthly_used;
  if (isOneTimeGrant(planId) && subscription) {
    periodStart = await grantStart(q, userId, subscription, now);
    if (row.plan_id === planId && hadBalance && Number(row.monthly_reset_at) === periodStart) {
      monthlyUsed = row.monthly_used;
    } else {
      // Upgrade a legacy calendar anchor lazily. Include outstanding reservations
      // and confirmed costs, never expired/cancelled rows or a previous grant.
      const ledger = await q<{ used: string }>(
        `SELECT COALESCE(sum(CASE WHEN export_type = 'clean-gift-mixed' THEN credit_cost - 1
          ELSE credit_cost END), 0) AS used FROM export_transactions
         WHERE user_id = $1 AND created_at >= $2 AND created_at <= $3
           AND export_type <> 'clean-trial'
           AND status IN ('reserved', 'confirmed')`,
        [userId, periodStart, now],
      );
      const giftUsage = planId === 'trial' ? await readActiveSignupGift(q, userId, now) : undefined;
      const preserveLegacy =
        row.plan_id === planId &&
        Number(row.updated_at) >= periodStart &&
        Number(row.monthly_reset_at) >= getTehranCreditPeriods(periodStart).monthStart &&
        (periodStart === Number(subscription.started_at) ||
          Number(row.monthly_reset_at) >= periodStart);
      monthlyUsed = Math.max(
        preserveLegacy ? row.monthly_used : 0,
        planId === 'trial' ? (giftUsage?.used ? 1 : 0) : Number(ledger.rows[0]?.used ?? 0),
      );
    }
  }
  const dailyUsed = Number(row.daily_reset_at) < dayStart ? 0 : row.daily_used;
  if (
    monthlyUsed !== row.monthly_used ||
    dailyUsed !== row.daily_used ||
    row.plan_id !== planId ||
    row.monthly_limit !== monthlyLimit ||
    row.daily_limit !== dailyLimit ||
    Number(row.monthly_reset_at) !== periodStart ||
    Number(row.daily_reset_at) !== dayStart
  ) {
    await q(
      `UPDATE export_credits SET monthly_used = $1, daily_used = $2, plan_id = $3,
        monthly_limit = $4, daily_limit = $5, monthly_reset_at = $6, daily_reset_at = $7, updated_at = $8
       WHERE user_id = $9`,
      [
        monthlyUsed,
        dailyUsed,
        planId,
        monthlyLimit,
        dailyLimit,
        periodStart,
        dayStart,
        now,
        userId,
      ],
    );
  }
  return {
    balance: {
      user_id: userId,
      plan_id: planId,
      monthly_used: monthlyUsed,
      monthly_limit: monthlyLimit,
      daily_used: dailyUsed,
      daily_limit: dailyLimit,
      monthly_reset_at: periodStart,
      daily_reset_at: dayStart,
    },
    sampledAt: now,
  };
}

export async function getOrCreateBalance(
  userId: string,
  planId: CreditPlanId | 'trial',
): Promise<CreditBalanceRow> {
  return withTransaction(async (q) => {
    const now = nowMs();
    await expireStaleReservations(q, now, userId);
    const subscription = isOneTimeGrant(planId)
      ? await activeSubscription(q, userId, now)
      : undefined;
    return (
      await getLockedBalance(
        q,
        userId,
        planId,
        now,
        subscription?.plan_id === planId ? subscription : undefined,
      )
    ).balance;
  });
}

// Read both states in one snapshot. A confirmation between separate "reserved"
// and "confirmed" queries must not look like permission for a second debit.
async function recentExport(
  userId: string,
  product: string,
  read: typeof query,
  at: number,
  includePending: boolean,
) {
  const cutoff = at - RETRY_WINDOW_MINUTES * 60_000;
  const result = await read<
    Pick<CreditTransactionRow, 'id' | 'status' | 'credit_cost'> & { effective_at: number | string }
  >(
    `SELECT id,status,credit_cost,COALESCE(completed_at,created_at) AS effective_at FROM export_transactions
     WHERE user_id=$1 AND product=$2 AND credit_cost>0 AND
       ((status = 'confirmed' AND COALESCE(completed_at,created_at)>$3
          AND ($5 OR COALESCE(completed_at,created_at)<=$4))
        OR ($5 AND status='reserved'))
     ORDER BY (status = 'confirmed') DESC, COALESCE(completed_at,created_at) DESC LIMIT 1`,
    [userId, product, cutoff, at, includePending],
  );
  const previous = result.rows[0];
  if (!previous || previous.credit_cost <= 0) {
    return null;
  }
  // Confirmation can race the initial balance sample. Compare with the time
  // after the read, without granting a retry for an invalid future timestamp.
  const asOf = includePending ? nowMs() : at;
  if (previous.status === 'confirmed' && Number(previous.effective_at) <= asOf) {
    return { confirmed: true, id: previous.id } as const;
  }
  return { confirmed: false } as const;
}

export async function checkRetryWindow(
  userId: string,
  product: string,
  read: typeof query = query,
  at: number = nowMs(),
) {
  const tx = await recentExport(userId, product, read, at, false);
  return tx?.confirmed ? tx.id : null;
}

async function activeCreditSnapshot(userId: string, product?: string) {
  return withTransaction(async (q) => {
    const owner = await q('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (owner.rowCount !== 1) {
      return undefined;
    }
    const now = nowMs();
    const subscription = await activeSubscription(q, userId, now);
    if (!subscription) {
      return undefined;
    }
    const planId = subscription.plan_id;
    await expireStaleReservations(q, now, userId);
    const { balance, sampledAt } = await getLockedBalance(q, userId, planId, now, subscription);
    if (Number(subscription.expires_at) <= sampledAt) {
      return undefined;
    }
    const previous = product ? await recentExport(userId, product, q, sampledAt, true) : null;
    const gift = planId === 'trial' ? undefined : await readActiveSignupGift(q, userId, sampledAt);
    return {
      balance: withCarriedGift(balance, gift),
      planId,
      previous,
      expiresAt: Number(subscription.expires_at),
    };
  });
}

export async function checkCredits(userId: string, product: string): Promise<CreditCheckResult> {
  const snapshot = await activeCreditSnapshot(userId, product);
  if (!snapshot) {
    return {
      allowed: false,
      creditsRemaining: 0,
      monthlyUsed: 0,
      monthlyLimit: 0,
      dailyUsed: 0,
      dailyLimit: 0,
      error: 'اشتراک فعال نیست.',
      upgradeUrl: '/pricing',
    };
  }
  const { balance, previous, planId } = snapshot;
  const creditCost = getCleanExportCreditCost(product);

  if (previous) {
    return {
      allowed: previous.confirmed,
      creditsRemaining: Math.max(0, balance.monthly_limit - balance.monthly_used),
      monthlyUsed: balance.monthly_used,
      monthlyLimit: balance.monthly_limit,
      dailyUsed: balance.daily_used,
      dailyLimit: balance.daily_limit,
      ...(previous.confirmed ? { retryToken: previous.id } : { inProgress: true }),
    };
  }

  const creditsRemaining = Math.max(0, balance.monthly_limit - balance.monthly_used);

  if (balance.daily_used >= balance.daily_limit) {
    return {
      allowed: false,
      creditsRemaining,
      monthlyUsed: balance.monthly_used,
      monthlyLimit: balance.monthly_limit,
      dailyUsed: balance.daily_used,
      dailyLimit: balance.daily_limit,
      error: 'سقف خروجی روزانه تمام شده است. فردا دوباره تلاش کنید.',
    };
  }

  if (balance.monthly_used + creditCost > balance.monthly_limit) {
    const exhausted = isOneTimeGrant(planId)
      ? 'اعتبار این بسته تمام شده است.'
      : 'اعتبار خروجی ماهانه تمام شده است.';
    return {
      allowed: false,
      creditsRemaining,
      monthlyUsed: balance.monthly_used,
      monthlyLimit: balance.monthly_limit,
      dailyUsed: balance.daily_used,
      dailyLimit: balance.daily_limit,
      error:
        creditCost > 1
          ? `برای این خروجی به ${creditCost.toLocaleString('fa-IR')} اعتبار نیاز است.`
          : exhausted,
      upgradeUrl: '/pricing',
    };
  }

  return {
    allowed: true,
    creditsRemaining: Math.max(0, creditsRemaining - creditCost),
    monthlyUsed: balance.monthly_used,
    monthlyLimit: balance.monthly_limit,
    dailyUsed: balance.daily_used,
    dailyLimit: balance.daily_limit,
  };
}

type Reservation = { reservationId: string; creditsRemaining: number };
type ReservationOrRetry =
  | Reservation
  | { retry: true; reservationId?: never; creditsRemaining: number };

export function reserveCredit(userId: string, product: string): Promise<Reservation>;
export function reserveCredit(
  userId: string,
  product: string,
  options: { respectRetryWindow: true },
): Promise<ReservationOrRetry>;
export async function reserveCredit(
  userId: string,
  product: string,
  options?: { respectRetryWindow: true },
): Promise<ReservationOrRetry> {
  const creditCost = getCleanExportCreditCost(product);
  return withTransaction(async (q) => {
    const owner = await q('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (owner.rowCount !== 1) {
      throw new Error('No active subscription');
    }
    const now = nowMs();
    const subscription = await activeSubscription(q, userId, now);
    if (!subscription) {
      throw new Error('No active subscription');
    }
    const planId = subscription.plan_id;
    await expireStaleReservations(q, now, userId);
    const { balance, sampledAt } = await getLockedBalance(q, userId, planId, now, subscription);
    if (Number(subscription.expires_at) <= sampledAt) {
      throw new Error('No active subscription');
    }
    const gift = planId === 'trial' ? undefined : await readActiveSignupGift(q, userId, sampledAt);
    const combined = withCarriedGift(balance, gift);
    const creditsRemaining = Math.max(0, combined.monthly_limit - combined.monthly_used);
    if (options?.respectRetryWindow) {
      // The advisory check before POST may already be stale. Spend only while
      // holding the owner lock and after checking this product again.
      const prior = await recentExport(userId, product, q, sampledAt, true);
      if (prior?.confirmed) {
        return { retry: true, creditsRemaining };
      }
      if (prior) {
        throw Object.assign(new Error('Export already in progress'), { creditsRemaining });
      }
    }
    if (creditCost > creditsRemaining) {
      throw Object.assign(new Error('Monthly credit limit exceeded'), { creditsRemaining });
    }
    if (balance.daily_used >= balance.daily_limit) {
      throw Object.assign(new Error('Daily credit limit exceeded'), { creditsRemaining });
    }
    // Gift expires earlier, so spend it first. The paid counter never includes
    // the gift portion. The export row records both portions atomically.
    const giftCost = gift && !gift.used ? 1 : 0;
    const paidCost = creditCost - giftCost;
    // Both counters and their anchors are part of the same lock/transaction.
    const updated = await q(
      `UPDATE export_credits SET monthly_used = monthly_used + $1, daily_used = daily_used + 1,
              updated_at = $2 WHERE user_id = $3`,
      [paidCost, sampledAt, userId],
    );
    if (updated.rowCount !== 1) {
      throw new Error('Credit balance unavailable');
    }
    const reservationId = randomUUID();
    // Keep the gift provenance even if a purchase commits in the same millisecond.
    await q(
      `INSERT INTO export_transactions (id,user_id,product,credit_cost,export_type,status,created_at)
       VALUES ($1,$2,$3,$4,$6,'reserved',$5)`,
      [
        reservationId,
        userId,
        product,
        creditCost,
        sampledAt,
        planId === 'trial' || giftCost === creditCost
          ? 'clean-trial'
          : giftCost
            ? GIFT_MIXED_EXPORT
            : 'clean',
      ],
    );
    return {
      reservationId,
      creditsRemaining: creditsRemaining - creditCost,
    };
  });
}

export function confirmExport(reservationId: string, userId: string): Promise<boolean> {
  return settleReservation(reservationId, userId, 'confirmed');
}

export function cancelReservation(reservationId: string, userId?: string): Promise<boolean> {
  return settleReservation(reservationId, userId, 'cancelled');
}

async function settleReservation(
  reservationId: string,
  userId: string | undefined,
  requested: 'confirmed' | 'cancelled',
): Promise<boolean> {
  return withTransaction(async (q) => {
    const tx = await q<CreditTransactionRow>(
      `SELECT id, user_id, status, credit_cost, export_type, created_at FROM export_transactions
       WHERE id = $1 AND ($2::text IS NULL OR user_id = $2) FOR UPDATE`,
      [reservationId, userId ?? null],
    );

    const reservation = tx.rows[0];
    if (reservation?.status !== 'reserved') {
      return reservation?.status === requested;
    }

    const now = nowMs();
    const expired = Number(reservation.created_at) < now - STALE_RESERVATION_MINUTES * 60_000;
    const status = expired ? 'expired' : requested;
    const updated = await q(
      "UPDATE export_transactions SET status = $3, completed_at = $1 WHERE id = $2 AND status = 'reserved'",
      [now, reservationId, status],
    );
    if (updated.rowCount !== 1) {
      return false;
    }
    if (status !== 'confirmed') {
      await refundReservation(q, reservation, now);
    }
    return status === requested;
  });
}

const STALE_RESERVATION_MINUTES = 10;
const MAX_STALE_PER_BATCH = 50;

async function refundReservation(
  q: typeof query,
  reservation: Pick<CreditTransactionRow, 'user_id' | 'credit_cost' | 'created_at' | 'export_type'>,
  now: number,
): Promise<void> {
  const period = getTehranCreditPeriods(Number(reservation.created_at));
  const mixed = reservation.export_type === GIFT_MIXED_EXPORT;
  const refundAmount = mixed ? "(CASE WHEN plan_id = 'trial' THEN 1 ELSE $1 END)" : '$1';
  // Old rows may have sub-second anchors from the previous implementation.
  // Accept anchors within the original period; never subtract from a newer one.
  // Gift-only reservations must not refund paid allowance. Mixed reservations
  // refund only their paid portion (or the gift portion if the trial is active
  // again); the gift ledger itself follows the reservation status.
  await q(
    `UPDATE export_credits
     SET monthly_used = CASE WHEN (
              (plan_id IN ('trial','pack-3') AND monthly_reset_at > 0 AND monthly_reset_at <= $8)
              OR (plan_id NOT IN ('trial','pack-3') AND monthly_reset_at >= $4 AND monthly_reset_at < $5)
            )
            AND (plan_id = 'trial' OR NOT $9::boolean)
            AND NOT (plan_id <> 'trial' AND EXISTS (
              SELECT 1 FROM subscriptions s WHERE s.user_id::text = $3 AND s.plan_id = 'trial'
                AND s.started_at <= $8 AND s.expires_at > $8
            ) AND NOT EXISTS (
              SELECT 1 FROM subscriptions s WHERE s.user_id::text = $3 AND s.plan_id <> 'trial'
                AND s.started_at <= $8
            ))
            THEN GREATEST(0, monthly_used - ${refundAmount}) ELSE monthly_used END,
         daily_used = CASE WHEN daily_reset_at >= $6 AND daily_reset_at < $7
            THEN GREATEST(0, daily_used - 1) ELSE daily_used END,
         updated_at = $2
     WHERE user_id = $3`,
    [
      mixed ? reservation.credit_cost - 1 : reservation.credit_cost,
      now,
      reservation.user_id,
      period.monthStart,
      period.nextMonthStart,
      period.dayStart,
      period.nextDayStart,
      Number(reservation.created_at),
      reservation.export_type === 'clean-trial',
    ],
  );
}

async function expireStaleReservations(
  q: typeof query,
  now: number,
  userId?: string,
): Promise<number> {
  const cutoff = now - STALE_RESERVATION_MINUTES * 60_000;
  // Bounded, skip in-flight confirm/cancel. The caller always holds these tx
  // rows before touching balances, matching cancellation's lock order.
  const stale = await q<
    Pick<CreditTransactionRow, 'id' | 'user_id' | 'credit_cost' | 'created_at' | 'export_type'>
  >(
    `WITH stale AS (
       SELECT id FROM export_transactions
       WHERE status = 'reserved' AND created_at < $2
         AND ($3::text IS NULL OR user_id = $3)
       ORDER BY user_id, created_at, id LIMIT $4 FOR UPDATE SKIP LOCKED
     )
     UPDATE export_transactions t SET status = 'expired', completed_at = $1
     FROM stale WHERE t.id = stale.id
     RETURNING t.id,t.user_id,t.credit_cost,t.created_at,t.export_type`,
    [now, cutoff, userId ?? null, MAX_STALE_PER_BATCH],
  );
  for (const row of stale.rows.sort((a, b) => a.user_id.localeCompare(b.user_id))) {
    await refundReservation(q, row, now);
  }
  return stale.rowCount ?? 0;
}

export async function cleanupStaleReservations(userId?: string): Promise<number> {
  return withTransaction((q) => expireStaleReservations(q, nowMs(), userId));
}

export async function getCreditBalance(userId: string): Promise<{
  monthlyUsed: number;
  monthlyLimit: number;
  dailyUsed: number;
  dailyLimit: number;
  planId: string;
  expiresAt: number | null;
}> {
  const snapshot = await activeCreditSnapshot(userId);
  if (!snapshot) {
    return {
      monthlyUsed: 0,
      monthlyLimit: 0,
      dailyUsed: 0,
      dailyLimit: 0,
      planId: 'free',
      expiresAt: null,
    };
  }
  const { balance, planId } = snapshot;
  return {
    monthlyUsed: balance.monthly_used,
    monthlyLimit: balance.monthly_limit,
    dailyUsed: balance.daily_used,
    dailyLimit: balance.daily_limit,
    planId,
    expiresAt: snapshot.expiresAt,
  };
}
