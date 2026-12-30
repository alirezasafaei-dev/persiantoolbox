import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelReservation,
  checkCredits,
  cleanupStaleReservations,
  confirmExport,
  getOrCreateBalance,
  getCreditBalance,
  reserveCredit,
} from '@/lib/server/credit-metering';
import { query } from '@/lib/server/db';
import { getTehranCreditPeriods } from '@/lib/server/tehran-credit-period';
import { up as exportCreditMigration } from '@/lib/server/migrations/add-export-credits';
import { getSignupGiftStatus } from '@/lib/server/trial';
import { getActiveSubscription } from '@/lib/subscriptions/subscription-manager';

const database = process.env['PT_CREDIT_TEST_DATABASE_URL'];
let userId: string;
let reservationId: string;
let client: Client;
const readState = async () => {
  const result = await query<{ status: string; monthly_used: number; daily_used: number }>(
    `SELECT t.status, c.monthly_used, c.daily_used FROM export_transactions t
      JOIN export_credits c ON t.user_id = c.user_id WHERE t.id = $1`,
    [reservationId],
  );
  return result.rows[0];
};

// Ensure both production requests reached their blocked rows before releasing the lock.
async function waitForBlockedQueries(count: number, target = 'export_transactions') {
  const until = performance.now() + 5000;
  do {
    await client.query('SELECT pg_stat_clear_snapshot()');
    const result = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count
      FROM pg_stat_activity WHERE datname = current_database() AND pid != pg_backend_pid()
      AND wait_event_type = 'Lock' AND query LIKE $1`,
      [`%${target}%`],
    );
    if ((result.rows[0]?.count ?? 0) >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  } while (performance.now() < until);
  throw new Error('Concurrent requests did not reach the fixture lock');
}

describe.skipIf(!database)('Credit settlement against disposable PostgreSQL', () => {
  beforeEach(async () => {
    const url = new URL(database ?? '');
    if (
      url.protocol !== 'postgresql:' ||
      url.hostname !== '127.0.0.1' ||
      url.port !== '54341' ||
      url.pathname !== '/pt_credit_fixture'
    ) {
      throw new Error('Expected dedicated loopback credit fixture');
    }
    vi.stubEnv('DATABASE_URL', url.toString());
    await exportCreditMigration();
    client = new Client({ connectionString: url.toString() });
    await client.connect();
    userId = randomUUID();
    reservationId = randomUUID();
    vi.useFakeTimers({ toFake: ['Date'] });
    // Same-day expiry cases backdate a reservation by 11 minutes. Keep them
    // inside one Tehran day. Boundary cases below advance Date explicitly.
    vi.setSystemTime(Date.UTC(2026, 11, 30, 12));
    const period = getTehranCreditPeriods(Date.now());
    await query(
      `INSERT INTO export_credits (user_id, plan_id,monthly_used,daily_used,monthly_limit,daily_limit,monthly_reset_at,daily_reset_at)
       VALUES ($1,'basic',5,3,10,3,$2,$3)`,
      [userId, period.monthStart, period.dayStart],
    );
    await query(
      `INSERT INTO export_transactions (id, user_id, product, credit_cost, created_at)
      VALUES ($1, $2, 'lease-agreement', 2, $3)`,
      [reservationId, userId, Date.now()],
    );
  });

  afterEach(async () => {
    if (client) await client.end();
    if (userId) {
      await query('DELETE FROM export_transactions WHERE user_id = $1', [userId]);
      await query('DELETE FROM export_credits WHERE user_id = $1', [userId]);
    }
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('does not reset usage repeatedly for requests in the same Tehran day/month with different milliseconds', async () => {
    const now = Date.UTC(2026, 11, 25, 12, 0, 0, 201);
    const day = Date.UTC(2026, 11, 24, 20, 30);
    const month = Date.UTC(2026, 10, 30, 20, 30);
    vi.setSystemTime(now);
    await query(
      "UPDATE export_credits SET plan_id = 'basic', monthly_limit = 10, daily_limit = 3, monthly_reset_at = $2, daily_reset_at = $3 WHERE user_id = $1",
      [userId, month, day],
    );
    expect(await getOrCreateBalance(userId, 'basic')).toMatchObject({
      monthly_used: 5,
      daily_used: 3,
      monthly_reset_at: month,
      daily_reset_at: day,
    });
    vi.setSystemTime(now + 431);
    expect(await getOrCreateBalance(userId, 'basic')).toMatchObject({
      monthly_used: 5,
      daily_used: 3,
      monthly_reset_at: month,
      daily_reset_at: day,
    });
  });

  it('does not refund an old reservation against already reset newer month/day counters', async () => {
    const old = Date.UTC(2026, 11, 31, 20, 29);
    const boundary = Date.UTC(2026, 11, 31, 20, 30);
    vi.setSystemTime(boundary + 60_000);
    await query('UPDATE export_transactions SET created_at = $2 WHERE id = $1', [
      reservationId,
      old,
    ]);
    await query(
      'UPDATE export_credits SET monthly_reset_at = $2, daily_reset_at = $2 WHERE user_id = $1',
      [userId, boundary],
    );
    await cancelReservation(reservationId, userId);
    expect(await readState()).toEqual({ status: 'cancelled', monthly_used: 5, daily_used: 3 });
  });

  it('can initialize a missing balance concurrently without duplicate-user errors', async () => {
    const newUser = randomUUID();
    try {
      const balances = await Promise.all([
        getOrCreateBalance(newUser, 'basic'),
        getOrCreateBalance(newUser, 'basic'),
      ]);
      expect(balances).toHaveLength(2);
      expect(balances.every((row) => row.monthly_used === 0 && row.daily_limit === 3)).toBe(true);
      const result = await query('SELECT id FROM export_credits WHERE user_id = $1', [newUser]);
      expect(result.rowCount).toBe(1);
    } finally {
      await query('DELETE FROM export_credits WHERE user_id = $1', [newUser]);
    }
  });

  it('persists reset markers during consecutive reserves across a Tehran calendar boundary', async () => {
    const now = Date.UTC(2026, 11, 25, 12, 0, 0, 201);
    const day = Date.UTC(2026, 11, 24, 20, 30);
    const month = Date.UTC(2026, 10, 30, 20, 30);
    vi.setSystemTime(now);
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      userId,
      `${userId}@example.invalid`,
      'fixture',
      now,
    ]);
    try {
      await query(
        "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'basic','active',$3,$4)",
        [randomUUID(), userId, now - 1000, now + 86400_000],
      );
      await query(
        "UPDATE export_credits SET plan_id='basic', monthly_limit=10, daily_limit=3, monthly_reset_at=$2, daily_reset_at=$3 WHERE user_id=$1",
        [userId, month - 31 * 86400_000, day - 86400_000],
      );
      await reserveCredit(userId, 'career');
      await reserveCredit(userId, 'business');
      const row = (
        await query(
          'SELECT monthly_used,daily_used,monthly_reset_at,daily_reset_at FROM export_credits WHERE user_id=$1',
          [userId],
        )
      ).rows[0];
      expect(row).toMatchObject({ monthly_used: 2, daily_used: 2 });
      expect(Number(row?.['monthly_reset_at'])).toBe(month);
      expect(Number(row?.['daily_reset_at'])).toBe(day);
    } finally {
      await query('DELETE FROM subscriptions WHERE user_id = $1', [userId]);
      await query('DELETE FROM users WHERE id = $1', [userId]);
    }
  });

  it('refunds only the monthly counter for a reservation from a prior day of the same month', async () => {
    const boundary = Date.UTC(2026, 11, 24, 20, 30);
    const month = Date.UTC(2026, 10, 30, 20, 30);
    vi.setSystemTime(boundary + 60_000);
    await query('UPDATE export_transactions SET created_at=$2 WHERE id=$1', [
      reservationId,
      boundary - 60_000,
    ]);
    await query(
      'UPDATE export_credits SET monthly_reset_at=$2,daily_reset_at=$3 WHERE user_id=$1',
      [userId, month, boundary],
    );
    await cancelReservation(reservationId, userId);
    expect(await readState()).toEqual({ status: 'cancelled', monthly_used: 3, daily_used: 3 });
  });

  it('lazily expires only the owner stale reservation, preserves fresh/other users and refunds within period', async () => {
    const anotherUser = randomUUID();
    const anotherReservation = randomUUID();
    try {
      const now = Date.now();
      await query('UPDATE export_transactions SET created_at=$2 WHERE id=$1', [
        reservationId,
        now - 11 * 60_000,
      ]);
      await query(
        "INSERT INTO export_transactions (id,user_id,product,credit_cost,created_at) VALUES ($1,$2,'business',1,$3)",
        [anotherReservation, anotherUser, now - 11 * 60_000],
      );
      const balance = await getOrCreateBalance(userId, 'basic');
      expect(balance).toMatchObject({ monthly_used: 3, daily_used: 2 });
      expect(await readState()).toEqual({ status: 'expired', monthly_used: 3, daily_used: 2 });
      const other = await query('SELECT status FROM export_transactions WHERE id=$1', [
        anotherReservation,
      ]);
      expect(other.rows[0]?.['status']).toBe('reserved');
      expect(await cleanupStaleReservations(userId)).toBe(0);
    } finally {
      await query('DELETE FROM export_transactions WHERE user_id=$1', [anotherUser]);
    }
  });

  it('bounds expiry batches to 50 and skips in-flight settlement', async () => {
    const now = Date.now();
    const ids = Array.from({ length: 52 }, () => randomUUID());
    try {
      await query(
        "INSERT INTO export_transactions (id,user_id,product,credit_cost,created_at) SELECT unnest($1::text[]),$2,'business',1,$3",
        [ids, userId, now - 11 * 60_000],
      );
      await client.query('BEGIN');
      await client.query('SELECT id FROM export_transactions WHERE id=$1 FOR UPDATE', [ids[0]]);
      try {
        expect(await cleanupStaleReservations(userId)).toBe(50);
      } finally {
        await client.query('COMMIT');
      }
      expect(await cleanupStaleReservations(userId)).toBe(2);
      expect(await cleanupStaleReservations(userId)).toBe(0);
      expect((await readState())?.status).toBe('reserved');
    } finally {
      await query('DELETE FROM export_transactions WHERE id=ANY($1::text[])', [ids]);
    }
  });

  it('serializes simultaneous exports at the daily limit without resetting usage', async () => {
    const now = Date.now();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      userId,
      `${userId}@example.invalid`,
      'fixture',
      now,
    ]);
    try {
      await query(
        "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'basic','active',$3,$4)",
        [randomUUID(), userId, now - 1000, now + 86400_000],
      );
      await query('UPDATE export_credits SET monthly_used=0,daily_used=0 WHERE user_id=$1', [
        userId,
      ]);
      const outcomes = await Promise.allSettled(
        Array.from({ length: 5 }, () => reserveCredit(userId, 'business')),
      );
      expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
      expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(2);
      expect(await getOrCreateBalance(userId, 'basic')).toMatchObject({
        monthly_used: 3,
        daily_used: 3,
      });
    } finally {
      await query('DELETE FROM subscriptions WHERE user_id=$1', [userId]);
      await query('DELETE FROM users WHERE id=$1', [userId]);
    }
  });

  it('samples period after a locked balance read that starts before midnight', async () => {
    const boundary = Date.UTC(2026, 11, 24, 20, 30);
    const month = Date.UTC(2026, 10, 30, 20, 30);
    vi.setSystemTime(boundary - 200);
    await query(
      'UPDATE export_credits SET monthly_used=5,daily_used=3,monthly_reset_at=$2,daily_reset_at=$3 WHERE user_id=$1',
      [userId, month, boundary - 86400_000],
    );
    await client.query('BEGIN');
    await client.query('SELECT id FROM export_credits WHERE user_id=$1 FOR UPDATE', [userId]);
    const reading = getOrCreateBalance(userId, 'basic');
    try {
      await waitForBlockedQueries(1, 'export_credits');
      vi.setSystemTime(boundary + 100);
    } finally {
      await client.query('COMMIT');
    }
    expect(await reading).toMatchObject({
      monthly_used: 5,
      daily_used: 0,
      daily_reset_at: boundary,
    });
  });

  it.each(['lazy', 'explicit'])(
    'expires a prior-day reservation once without refunding the new Tehran day (%s)',
    async (trigger) => {
      const boundary = Date.UTC(2026, 11, 30, 20, 30);
      const month = Date.UTC(2026, 10, 30, 20, 30);
      vi.setSystemTime(boundary + 5 * 60_000);
      await query('UPDATE export_transactions SET created_at=$2 WHERE id=$1', [
        reservationId,
        boundary - 6 * 60_000,
      ]);
      await query(
        'UPDATE export_credits SET monthly_reset_at=$2,daily_reset_at=$3 WHERE user_id=$1',
        [userId, month, boundary],
      );
      if (trigger === 'lazy') {
        const balance = await getOrCreateBalance(userId, 'basic');
        expect(balance).toMatchObject({ monthly_used: 3, daily_used: 3 });
      } else {
        expect(await cleanupStaleReservations()).toBe(1);
      }
      expect(await readState()).toEqual({ status: 'expired', monthly_used: 3, daily_used: 3 });
      expect(await cleanupStaleReservations(userId)).toBe(0);
      await cancelReservation(reservationId, userId);
      expect(await readState()).toEqual({ status: 'expired', monthly_used: 3, daily_used: 3 });
    },
  );

  it('stale cleanup across a month boundary never credits the new period', async () => {
    const boundary = Date.UTC(2026, 11, 31, 20, 30);
    vi.setSystemTime(boundary + 15 * 60_000);
    await query('UPDATE export_transactions SET created_at=$2 WHERE id=$1', [
      reservationId,
      boundary - 60_000,
    ]);
    await query(
      'UPDATE export_credits SET monthly_reset_at=$2,daily_reset_at=$2 WHERE user_id=$1',
      [userId, boundary],
    );
    expect(await cleanupStaleReservations(userId)).toBe(1);
    expect(await readState()).toEqual({ status: 'expired', monthly_used: 5, daily_used: 3 });
  });

  it('does not restore paid monthly credits from a reservation made during the earlier signup gift', async () => {
    const now = Date.now();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      userId,
      `${userId}@example.invalid`,
      'fixture',
      now - 1000,
    ]);
    try {
      await query(
        "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'trial','canceled',$3,$4),($5,$2,'basic','active',$6,$7)",
        [
          randomUUID(),
          userId,
          now - 60_000,
          now + 86400_000,
          randomUUID(),
          now - 1000,
          now + 86400_000,
        ],
      );
      await query('UPDATE export_transactions SET created_at=$2,credit_cost=1 WHERE id=$1', [
        reservationId,
        now - 2000,
      ]);
      await cancelReservation(reservationId, userId);
      expect(await readState()).toEqual({ status: 'cancelled', monthly_used: 5, daily_used: 2 });
    } finally {
      await query('DELETE FROM subscriptions WHERE user_id=$1', [userId]);
      await query('DELETE FROM users WHERE id=$1', [userId]);
    }
  });

  it('uses the paid tier that commits under owner lock instead of restoring stale trial limits', async () => {
    const now = Date.now();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      userId,
      `${userId}@example.invalid`,
      'fixture',
      now - 1000,
    ]);
    try {
      await query(
        "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'trial','active',$3,$4)",
        [randomUUID(), userId, now - 1000, now + 86400_000],
      );
      await query(
        "UPDATE export_credits SET plan_id='trial',monthly_used=1,monthly_limit=1,daily_used=1,daily_limit=1 WHERE user_id=$1",
        [userId],
      );
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const reading = getCreditBalance(userId);
      try {
        await waitForBlockedQueries(1, 'FROM users');
        await client.query("UPDATE subscriptions SET status='canceled' WHERE user_id=$1", [userId]);
        await client.query(
          "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'basic','active',$3,$4)",
          [randomUUID(), userId, now, now + 86400_000],
        );
      } finally {
        await client.query('COMMIT');
      }
      expect(await reading).toMatchObject({
        planId: 'basic',
        monthlyUsed: 0,
        monthlyLimit: 10,
        dailyUsed: 1,
        dailyLimit: 3,
      });
    } finally {
      await query('DELETE FROM subscriptions WHERE user_id=$1', [userId]);
      await query('DELETE FROM users WHERE id=$1', [userId]);
    }
  });

  it('meters generic contractor/rental legal products at two and writing at one, with exact cancellation refund', async () => {
    const now = Date.now();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      userId,
      `${userId}@example.invalid`,
      'fixture',
      now,
    ]);
    try {
      await query(
        "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'basic','active',$3,$4)",
        [randomUUID(), userId, now - 1000, now + 86400_000],
      );
      await query('UPDATE export_credits SET monthly_used=0,daily_used=0 WHERE user_id=$1', [
        userId,
      ]);
      const contractor = await reserveCredit(userId, 'construction-contractor');
      const rental = await reserveCredit(userId, 'lease-agreement');
      const writing = await reserveCredit(userId, 'writing');
      expect(await getCreditBalance(userId)).toMatchObject({ monthlyUsed: 5, dailyUsed: 3 });
      expect(contractor.creditsRemaining).toBe(8);
      expect(rental.creditsRemaining).toBe(6);
      expect(writing.creditsRemaining).toBe(5);
      await cancelReservation(contractor.reservationId, userId);
      await confirmExport(rental.reservationId, userId);
      await confirmExport(writing.reservationId, userId);
      expect(await getCreditBalance(userId)).toMatchObject({ monthlyUsed: 3, dailyUsed: 2 });
    } finally {
      await query('DELETE FROM subscriptions WHERE user_id=$1', [userId]);
      await query('DELETE FROM users WHERE id=$1', [userId]);
    }
  });

  it('refunds a two-credit reservation only once when cancellations overlap', async () => {
    await client.query('BEGIN');
    await client.query('SELECT id FROM export_transactions WHERE id = $1 FOR UPDATE', [
      reservationId,
    ]);
    const cancellations = Promise.all([
      cancelReservation(reservationId, userId),
      cancelReservation(reservationId, userId),
    ]);
    try {
      await waitForBlockedQueries(2);
    } finally {
      await client.query('COMMIT');
    }
    await cancellations;
    expect(await readState()).toEqual({ status: 'cancelled', monthly_used: 3, daily_used: 2 });
  }, 12000);

  it('preserves confirmed reservation when confirmation wins a concurrent cancellation', async () => {
    await client.query('BEGIN');
    await client.query('SELECT id FROM export_transactions WHERE id = $1 FOR UPDATE', [
      reservationId,
    ]);
    const confirmation = confirmExport(reservationId, userId);
    await waitForBlockedQueries(1);
    const cancellation = cancelReservation(reservationId, userId);
    try {
      await waitForBlockedQueries(2);
    } finally {
      await client.query('COMMIT');
    }
    await Promise.all([confirmation, cancellation]);
    expect(await readState()).toEqual({ status: 'confirmed', monthly_used: 5, daily_used: 3 });
  }, 12000);

  it('does not refund a reservation belonging to another account', async () => {
    await cancelReservation(reservationId, randomUUID());
    expect(await readState()).toEqual({ status: 'reserved', monthly_used: 5, daily_used: 3 });
  });

  it('expires a stale reservation once without touching fresh reservations', async () => {
    expect(await cleanupStaleReservations()).toBe(0);
    await query('UPDATE export_transactions SET created_at = $1 WHERE id = $2', [
      Date.now() - 11 * 60_000,
      reservationId,
    ]);
    expect(await cleanupStaleReservations()).toBe(1);
    expect(await cleanupStaleReservations()).toBe(0);
    await cancelReservation(reservationId, userId);
    expect(await readState()).toEqual({ status: 'expired', monthly_used: 3, daily_used: 2 });
  });
  it('rolls back expiry if the balance update fails', async () => {
    await query('UPDATE export_transactions SET created_at = $1 WHERE id = $2', [
      Date.now() - 11 * 60_000,
      reservationId,
    ]);
    await query(
      `ALTER TABLE export_credits ADD CONSTRAINT fixture_no_refund CHECK (monthly_used >= 5)`,
    );
    try {
      await expect(cleanupStaleReservations()).rejects.toThrow();
      expect(await readState()).toEqual({ status: 'reserved', monthly_used: 5, daily_used: 3 });
    } finally {
      await query('ALTER TABLE export_credits DROP CONSTRAINT fixture_no_refund');
    }
  });
});

describe.skipIf(!database)('One-time grants on disposable PostgreSQL', () => {
  const boundary = Date.UTC(2026, 11, 31, 20, 30);
  const day = 86_400_000;
  const start = boundary - 2 * 60 * 60_000;
  let owner: string;
  let subscription: string;

  beforeEach(async () => {
    const url = new URL(database ?? '');
    if (
      url.protocol !== 'postgresql:' ||
      url.host !== '127.0.0.1:54341' ||
      url.pathname !== '/pt_credit_fixture'
    ) {
      throw new Error('Expected dedicated loopback credit fixture');
    }
    vi.stubEnv('DATABASE_URL', url.toString());
    await exportCreditMigration();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);
    owner = randomUUID();
    subscription = randomUUID();
    await query('INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)', [
      owner,
      `${owner}@example.invalid`,
      'fixture',
      start,
    ]);
  });

  afterEach(async () => {
    if (owner) {
      await query('DELETE FROM payment_fulfillments WHERE subscription_id=$1', [subscription]);
      await query('DELETE FROM export_transactions WHERE user_id=$1', [owner]);
      await query('DELETE FROM export_credits WHERE user_id=$1', [owner]);
      await query('DELETE FROM subscriptions WHERE user_id=$1', [owner]);
      await query('DELETE FROM payments WHERE user_id=$1', [owner]);
      await query('DELETE FROM users WHERE id=$1', [owner]);
    }
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  async function grant(plan: string, from = start, days = plan === 'trial' ? 7 : 30) {
    await query(
      "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,$3,'active',$4,$5)",
      [subscription, owner, plan, from, from + days * day],
    );
  }

  async function spend(product: string) {
    const tx = await reserveCredit(owner, product);
    await confirmExport(tx.reservationId, owner);
    return tx;
  }

  async function renewal(
    from: number,
    status = 'completed',
    recordedStart: number | string = from,
  ) {
    const id = randomUUID();
    await query(
      "INSERT INTO payments (id,user_id,amount,method,status,created_at,metadata) VALUES ($1,$2,49000,'zarinpal',$3,$4,$5)",
      [id, owner, status, start, JSON.stringify({ planId: 'pack-3' })],
    );
    await query(
      "INSERT INTO payment_fulfillments (payment_id,subscription_id,fulfillment_type,fulfilled_at,metadata) VALUES ($1,$2,'subscription',$3,$4)",
      [
        id,
        subscription,
        start,
        JSON.stringify({
          planId: 'pack-3',
          coverageStartAt: recordedStart,
          coverageEndAt: from + 30 * day,
        }),
      ],
    );
  }

  it.each(['trial', 'pack-3'])(
    'keeps an exhausted %s exhausted after a new Tehran month',
    async (plan) => {
      await grant(plan);
      if (plan === 'pack-3') await spend('lease-agreement');
      expect((await spend('career')).creditsRemaining).toBe(0);
      vi.setSystemTime(boundary);
      expect(await getCreditBalance(owner)).toMatchObject({
        monthlyUsed: plan === 'trial' ? 1 : 3,
        dailyUsed: 0,
      });
      expect(await checkCredits(owner, 'business')).toMatchObject({
        allowed: false,
        creditsRemaining: 0,
      });
      await expect(reserveCredit(owner, 'business')).rejects.toThrow('Monthly credit limit');
      vi.setSystemTime(start + (plan === 'trial' ? 7 : 30) * day);
      expect((await getCreditBalance(owner)).planId).toBe('free');
    },
  );

  it('retains a single remaining credit across the boundary even when two reserves compete', async () => {
    await grant('pack-3');
    await spend('lease-agreement');
    vi.setSystemTime(boundary + 1);
    expect(await checkCredits(owner, 'sale-agreement')).toMatchObject({
      allowed: false,
      creditsRemaining: 1,
    });
    const results = await Promise.allSettled([
      reserveCredit(owner, 'business'),
      reserveCredit(owner, 'career'),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 3, dailyUsed: 1 });
  });

  it('retains a legacy calendar counter and reconciles a later reset from only the current ledger', async () => {
    await grant('pack-3');
    await spend('lease-agreement');
    const month = getTehranCreditPeriods(start).monthStart;
    await query('UPDATE export_credits SET monthly_reset_at=$2 WHERE user_id=$1', [owner, month]);
    vi.setSystemTime(boundary);
    expect((await getCreditBalance(owner)).monthlyUsed).toBe(2);
    await query(
      'UPDATE export_credits SET monthly_used=0,monthly_reset_at=$2,updated_at=$2 WHERE user_id=$1',
      [owner, boundary],
    );
    expect((await getCreditBalance(owner)).monthlyUsed).toBe(2);
    expect((await spend('business')).creditsRemaining).toBe(0);
  });

  it.each(['cancel', 'expire'])(
    'refunds the same pack across months only once on %s',
    async (mode) => {
      await grant('pack-3');
      vi.setSystemTime(boundary - 60_000);
      const tx = await reserveCredit(owner, 'lease-agreement');
      vi.setSystemTime(boundary + 100);
      await spend('career');
      expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 3, dailyUsed: 1 });
      if (mode === 'expire') {
        vi.setSystemTime(boundary + 11 * 60_000);
        expect(await cleanupStaleReservations(owner)).toBe(1);
      }
      await cancelReservation(tx.reservationId, owner);
      await cancelReservation(tx.reservationId, owner);
      expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 1, dailyUsed: 1 });
    },
  );

  it('activates a prepaid renewal only at the recorded coverage start and isolates older refunds', async () => {
    await grant('pack-3', start, 60);
    const next = start + 30 * day;
    await renewal(next);
    await spend('career');
    vi.setSystemTime(next - 1000);
    expect((await getCreditBalance(owner)).monthlyUsed).toBe(1);
    const old = await reserveCredit(owner, 'lease-agreement');
    vi.setSystemTime(next);
    expect((await spend('sale-agreement')).creditsRemaining).toBe(1);
    await cancelReservation(old.reservationId, owner);
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 2, dailyUsed: 1 });
  });

  it('ignores malformed and unsettled renewal evidence', async () => {
    await grant('pack-3');
    await spend('lease-agreement');
    await renewal(start + 1, 'pending');
    await renewal(start + 1, 'completed', 'broken');
    vi.setSystemTime(start + 2000);
    expect((await getCreditBalance(owner)).monthlyUsed).toBe(2);
  });

  it('does not open a future-dated grant early', async () => {
    await grant('pack-3', boundary);
    expect(await getActiveSubscription(owner)).toBeUndefined();
    expect((await getCreditBalance(owner)).planId).toBe('free');
    await expect(reserveCredit(owner, 'business')).rejects.toThrow('No active subscription');
  });

  it('serializes same-product export attempts across tabs and rechecks confirmed retries under the owner lock', async () => {
    await grant('pack-3');
    const attempt = () => reserveCredit(owner, 'business', { respectRetryWindow: true });
    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.reason).toMatchObject({
      message: 'Export already in progress',
      creditsRemaining: 2,
    });
    const first = results.find((result) => result.status === 'fulfilled')?.value;
    if (!first?.reservationId) throw new Error('Missing new reservation');
    expect(await cancelReservation(first.reservationId, owner)).toBe(true);
    const retry = await attempt();
    if (!retry.reservationId) throw new Error('Missing replacement after cancellation');
    expect(await confirmExport(retry.reservationId, owner)).toBe(true);
    expect(await attempt()).toEqual({ retry: true, creditsRemaining: 2 });
    await spend('lease-agreement');
    expect(await attempt()).toEqual({ retry: true, creditsRemaining: 0 });
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 3, dailyUsed: 2 });
  });

  it('does not make a future-dated confirmation a clean retry or charge over uncertain history', async () => {
    await grant('pack-3');
    const first = await reserveCredit(owner, 'business');
    expect(await confirmExport(first.reservationId, owner)).toBe(true);
    await query('UPDATE export_transactions SET completed_at=$1 WHERE id=$2', [
      start + day,
      first.reservationId,
    ]);
    expect(await checkCredits(owner, 'business')).toMatchObject({
      allowed: false,
      inProgress: true,
    });
    await expect(reserveCredit(owner, 'business', { respectRetryWindow: true })).rejects.toThrow(
      'Export already in progress',
    );
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 1, dailyUsed: 1 });
  });

  it('starts the 30-minute retry at successful confirmation, with a precise exclusive boundary', async () => {
    await grant('trial');
    expect(await checkCredits(owner, 'lease-agreement')).toMatchObject({
      allowed: false,
      creditsRemaining: 1,
    });
    const tx = await reserveCredit(owner, 'career');
    expect(await checkCredits(owner, 'career')).toMatchObject({
      allowed: false,
      inProgress: true,
      creditsRemaining: 0,
    });
    vi.setSystemTime(start + 90_000);
    expect(await confirmExport(tx.reservationId, owner)).toBe(true);
    vi.setSystemTime(start + 90_000 + 30 * 60_000 - 1);
    expect(await checkCredits(owner, 'career')).toMatchObject({
      allowed: true,
      retryToken: tx.reservationId,
      creditsRemaining: 0,
    });
    expect(await checkCredits(owner, 'business')).toMatchObject({
      allowed: false,
      creditsRemaining: 0,
    });
    vi.setSystemTime(start + 90_000 + 30 * 60_000);
    expect(await checkCredits(owner, 'career')).toMatchObject({
      allowed: false,
      creditsRemaining: 0,
    });
  });

  it('never promotes an absent, cancelled or reserved signup gift as available', async () => {
    expect((await getSignupGiftStatus(owner)).status).toBe('unavailable');
    await grant('trial');
    expect((await getSignupGiftStatus(owner)).status).toBe('available');
    expect(await getCreditBalance(owner)).toMatchObject({
      planId: 'trial',
      expiresAt: start + 7 * day,
    });
    const tx = await reserveCredit(owner, 'business');
    expect((await getSignupGiftStatus(owner)).status).toBe('pending');
    expect(await cancelReservation(tx.reservationId, owner)).toBe(true);
    expect((await getSignupGiftStatus(owner)).status).toBe('available');
    await query("UPDATE subscriptions SET status='canceled' WHERE user_id=$1", [owner]);
    expect((await getSignupGiftStatus(owner)).status).toBe('unavailable');
  });

  it('distinguishes an idempotent retry from an unauthorized or conflicting settlement', async () => {
    await grant('pack-3');
    const { reservationId: id } = await reserveCredit(owner, 'lease-agreement');
    expect(await confirmExport(id, randomUUID())).toBe(false);
    expect(await cancelReservation(id, randomUUID())).toBe(false);
    expect(await confirmExport(id, owner)).toBe(true);
    expect(await confirmExport(id, owner)).toBe(true);
    expect(await cancelReservation(id, owner)).toBe(false);
    expect((await getCreditBalance(owner)).monthlyUsed).toBe(2);
  });

  it('rejects late confirmation and returns the held cost exactly once', async () => {
    await grant('pack-3');
    const { reservationId: id } = await reserveCredit(owner, 'lease-agreement');
    vi.setSystemTime(start + 11 * 60_000);
    expect(await confirmExport(id, owner)).toBe(false);
    expect(
      (await query('SELECT status FROM export_transactions WHERE id=$1', [id])).rows[0],
    ).toEqual({ status: 'expired' });
    expect(await cleanupStaleReservations(owner)).toBe(0);
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 0, dailyUsed: 0 });
  });

  it('keeps a gift debit out of the paid grant when the two commits share a timestamp', async () => {
    await grant('trial');
    const { reservationId: gift } = await reserveCredit(owner, 'career');
    await query("UPDATE subscriptions SET status='canceled' WHERE user_id=$1", [owner]);
    subscription = randomUUID();
    await grant('pack-3');
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 0, dailyUsed: 1 });
    await spend('lease-agreement');
    await cancelReservation(gift, owner);
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 2, dailyUsed: 1 });
  });

  it('still resets recurring limits on the first day of a Tehran month', async () => {
    await grant('basic');
    await spend('lease-agreement');
    vi.setSystemTime(boundary);
    expect(await getCreditBalance(owner)).toMatchObject({ monthlyUsed: 0, dailyUsed: 0 });
  });
});
