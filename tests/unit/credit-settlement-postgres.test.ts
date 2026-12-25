import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelReservation,
  cleanupStaleReservations,
  confirmExport,
} from '@/lib/server/credit-metering';
import { query } from '@/lib/server/db';
import { up as exportCreditMigration } from '@/lib/server/migrations/add-export-credits';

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
async function waitForBlockedQueries(count: number) {
  const until = Date.now() + 5000;
  do {
    await client.query('SELECT pg_stat_clear_snapshot()');
    const result = await client.query<{ count: number }>(`SELECT count(*)::int AS count
      FROM pg_stat_activity WHERE datname = current_database() AND pid != pg_backend_pid()
      AND wait_event_type = 'Lock' AND query LIKE '%export_transactions%'`);
    if ((result.rows[0]?.count ?? 0) >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  } while (Date.now() < until);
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
    await query(
      `INSERT INTO export_credits (user_id, monthly_used, daily_used) VALUES ($1, 5, 3)`,
      [userId],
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
    vi.unstubAllEnvs();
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
