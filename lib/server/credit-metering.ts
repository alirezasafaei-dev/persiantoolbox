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

type CreditTransactionRow = {
  id: string;
  user_id: string;
  product: string;
  credit_cost: number;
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
): Promise<{ balance: CreditBalanceRow; sampledAt: number }> {
  const { monthlyLimit, dailyLimit } = getPlanLimits(planId);
  const { dayStart: initialDay, monthStart: initialMonth } = getTehranCreditPeriods(initialNow);
  const read = () =>
    q<CreditBalanceRow>(
      `SELECT user_id, plan_id, monthly_used, monthly_limit, daily_used, daily_limit,
            monthly_reset_at, daily_reset_at
     FROM export_credits WHERE user_id = $1 FOR UPDATE`,
      [userId],
    );
  let row = (await read()).rows[0];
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
  const monthlyUsed =
    Number(row.monthly_reset_at) < monthStart || (row.plan_id === 'trial' && planId !== 'trial')
      ? 0
      : row.monthly_used;
  const dailyUsed = Number(row.daily_reset_at) < dayStart ? 0 : row.daily_used;
  if (
    monthlyUsed !== row.monthly_used ||
    dailyUsed !== row.daily_used ||
    row.plan_id !== planId ||
    row.monthly_limit !== monthlyLimit ||
    row.daily_limit !== dailyLimit ||
    Number(row.monthly_reset_at) !== monthStart ||
    Number(row.daily_reset_at) !== dayStart
  ) {
    await q(
      `UPDATE export_credits SET monthly_used = $1, daily_used = $2, plan_id = $3,
        monthly_limit = $4, daily_limit = $5, monthly_reset_at = $6, daily_reset_at = $7, updated_at = $8
       WHERE user_id = $9`,
      [monthlyUsed, dailyUsed, planId, monthlyLimit, dailyLimit, monthStart, dayStart, now, userId],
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
      monthly_reset_at: monthStart,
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
    return (await getLockedBalance(q, userId, planId, now)).balance;
  });
}

export async function checkRetryWindow(
  userId: string,
  product: string,
  read: typeof query = query,
  at: number = nowMs(),
): Promise<string | null> {
  const cutoff = at - RETRY_WINDOW_MINUTES * 60 * 1000;
  const result = await read<CreditTransactionRow>(
    `SELECT id, user_id, product, credit_cost, status, created_at
     FROM export_transactions
     WHERE user_id = $1 AND product = $2 AND status = 'confirmed' AND created_at > $3
     ORDER BY created_at DESC LIMIT 1`,
    [userId, product, cutoff],
  );

  if (result.rowCount && result.rowCount > 0) {
    const tx = result.rows[0];
    if (tx && tx.credit_cost > 0) {
      return tx.id;
    }
  }
  return null;
}

async function activeCreditSnapshot(userId: string, product?: string) {
  return withTransaction(async (q) => {
    const owner = await q('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (owner.rowCount !== 1) {
      return undefined;
    }
    const now = nowMs();
    const active = await q<{ plan_id: string; expires_at: string | number }>(
      `SELECT plan_id, expires_at FROM subscriptions WHERE user_id=$1 AND status='active' AND expires_at>$2
       ORDER BY expires_at DESC LIMIT 1`,
      [userId, now],
    );
    const subscription = active.rows[0];
    if (!subscription) {
      return undefined;
    }
    const planId = subscription.plan_id as CreditPlanId | 'trial';
    await expireStaleReservations(q, now, userId);
    const { balance, sampledAt } = await getLockedBalance(q, userId, planId, now);
    if (Number(subscription.expires_at) <= sampledAt) {
      return undefined;
    }
    const retryTxId = product ? await checkRetryWindow(userId, product, q, sampledAt) : null;
    return { balance, planId, retryTxId };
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
  const { balance, retryTxId } = snapshot;
  const creditCost = getCleanExportCreditCost(product);

  if (retryTxId) {
    return {
      allowed: true,
      creditsRemaining: Math.max(0, balance.monthly_limit - balance.monthly_used),
      monthlyUsed: balance.monthly_used,
      monthlyLimit: balance.monthly_limit,
      dailyUsed: balance.daily_used,
      dailyLimit: balance.daily_limit,
      retryToken: retryTxId,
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
          : 'اعتبار خروجی ماهانه تمام شده است.',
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

export async function reserveCredit(
  userId: string,
  product: string,
): Promise<{ reservationId: string; creditsRemaining: number }> {
  const creditCost = getCleanExportCreditCost(product);
  return withTransaction(async (q) => {
    const owner = await q('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (owner.rowCount !== 1) {
      throw new Error('No active subscription');
    }
    const now = nowMs();
    const subResult = await q<{ plan_id: string; expires_at: string | number }>(
      `SELECT plan_id, expires_at FROM subscriptions WHERE user_id = $1 AND status = 'active' AND expires_at > $2
       ORDER BY expires_at DESC LIMIT 1`,
      [userId, now],
    );
    if (!subResult.rows[0]) {
      throw new Error('No active subscription');
    }
    const planId = subResult.rows[0].plan_id as CreditPlanId | 'trial';
    await expireStaleReservations(q, now, userId);
    const { balance, sampledAt } = await getLockedBalance(q, userId, planId, now);
    if (Number(subResult.rows[0].expires_at) <= sampledAt) {
      throw new Error('No active subscription');
    }
    if (balance.monthly_used + creditCost > balance.monthly_limit) {
      throw new Error('Monthly credit limit exceeded');
    }
    if (balance.daily_used >= balance.daily_limit) {
      throw new Error('Daily credit limit exceeded');
    }
    // Both counters and their anchors are part of the same lock/transaction.
    const updated = await q(
      `UPDATE export_credits SET monthly_used = monthly_used + $1, daily_used = daily_used + 1,
              updated_at = $2 WHERE user_id = $3`,
      [creditCost, sampledAt, userId],
    );
    if (updated.rowCount !== 1) {
      throw new Error('Credit balance unavailable');
    }
    const reservationId = randomUUID();
    await q(
      `INSERT INTO export_transactions (id,user_id,product,credit_cost,export_type,status,created_at)
       VALUES ($1,$2,$3,$4,'clean','reserved',$5)`,
      [reservationId, userId, product, creditCost, sampledAt],
    );
    return {
      reservationId,
      creditsRemaining: balance.monthly_limit - balance.monthly_used - creditCost,
    };
  });
}

export async function confirmExport(reservationId: string, userId: string): Promise<void> {
  const now = nowMs();
  // eslint-disable-next-line quotes
  await query(
    "UPDATE export_transactions SET status = 'confirmed', completed_at = $1 WHERE id = $2 AND user_id = $3 AND status = 'reserved'",
    [now, reservationId, userId],
  );
}

export async function cancelReservation(reservationId: string, userId?: string): Promise<void> {
  await withTransaction(async (q) => {
    const tx = await q<CreditTransactionRow>(
      `SELECT id, user_id, status, credit_cost, created_at FROM export_transactions
       WHERE id = $1 AND ($2::text IS NULL OR user_id = $2) FOR UPDATE`,
      [reservationId, userId ?? null],
    );

    if (tx.rowCount === 0 || !tx.rows[0] || tx.rows[0].status !== 'reserved') {
      return;
    }

    const now = nowMs();
    await q(
      "UPDATE export_transactions SET status = 'cancelled', completed_at = $1 WHERE id = $2 AND status = 'reserved'",
      [now, reservationId],
    );

    await refundReservation(q, tx.rows[0], now);
  });
}

const STALE_RESERVATION_MINUTES = 10;
const MAX_STALE_PER_BATCH = 50;

async function refundReservation(
  q: typeof query,
  reservation: Pick<CreditTransactionRow, 'user_id' | 'credit_cost' | 'created_at'>,
  now: number,
): Promise<void> {
  const period = getTehranCreditPeriods(Number(reservation.created_at));
  // Old rows may have sub-second anchors from the previous implementation.
  // Accept anchors within the original period; never subtract from a newer one.
  // Initial signup gift usage is cleared when moving to a paid tier. A pending
  // reservation provably made before any paid subscription cannot refund that
  // new monthly allowance (daily usage still follows the existing day rule).
  await q(
    `UPDATE export_credits
     SET monthly_used = CASE WHEN monthly_reset_at >= $4 AND monthly_reset_at < $5
            AND NOT (plan_id <> 'trial' AND EXISTS (
              SELECT 1 FROM subscriptions s WHERE s.user_id::text = $3 AND s.plan_id = 'trial'
                AND s.started_at <= $8 AND s.expires_at > $8
            ) AND NOT EXISTS (
              SELECT 1 FROM subscriptions s WHERE s.user_id::text = $3 AND s.plan_id <> 'trial'
                AND s.started_at <= $8
            ))
            THEN GREATEST(0, monthly_used - $1) ELSE monthly_used END,
         daily_used = CASE WHEN daily_reset_at >= $6 AND daily_reset_at < $7
            THEN GREATEST(0, daily_used - 1) ELSE daily_used END,
         updated_at = $2
     WHERE user_id = $3`,
    [
      reservation.credit_cost,
      now,
      reservation.user_id,
      period.monthStart,
      period.nextMonthStart,
      period.dayStart,
      period.nextDayStart,
      Number(reservation.created_at),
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
    Pick<CreditTransactionRow, 'id' | 'user_id' | 'credit_cost' | 'created_at'>
  >(
    `WITH stale AS (
       SELECT id FROM export_transactions
       WHERE status = 'reserved' AND created_at < $2
         AND ($3::text IS NULL OR user_id = $3)
       ORDER BY user_id, created_at, id LIMIT $4 FOR UPDATE SKIP LOCKED
     )
     UPDATE export_transactions t SET status = 'expired', completed_at = $1
     FROM stale WHERE t.id = stale.id
     RETURNING t.id,t.user_id,t.credit_cost,t.created_at`,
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
}> {
  const snapshot = await activeCreditSnapshot(userId);
  if (!snapshot) {
    return { monthlyUsed: 0, monthlyLimit: 0, dailyUsed: 0, dailyLimit: 0, planId: 'free' };
  }
  const { balance, planId } = snapshot;
  return {
    monthlyUsed: balance.monthly_used,
    monthlyLimit: balance.monthly_limit,
    dailyUsed: balance.daily_used,
    dailyLimit: balance.daily_limit,
    planId,
  };
}
