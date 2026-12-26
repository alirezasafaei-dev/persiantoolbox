import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Page } from '@playwright/test';
import { Client } from 'pg';

export const creditDatabase = process.env['PT_CREDIT_TEST_DATABASE_URL'];

// Several browser scenarios share a loopback address. Respect the real
// ten-per-minute limit and leave the limiter records untouched between runs.
export async function awaitExportWindow(client: Client, requests: number) {
  const { rows } = await client.query<{ latest: string | null }>(
    "SELECT MAX(window_start) AS latest FROM rate_limits WHERE key LIKE 'export:token:%' AND count > $1",
    [10 - requests],
  );
  const pending = Number(rows[0]?.latest ?? 0) + 60_100 - Date.now();
  if (pending > 60_100) {
    throw new Error('Local credit fixture clock is ahead of the test clock');
  }
  if (pending > 0) {
    await wait(pending);
  }
}

/** A disposable local pack, never a provider checkout or a user-supplied account. */
export async function withLocalCreditAccount(
  page: Page,
  baseURL: string | undefined,
  exercise: (ledger: () => Promise<unknown[]>) => Promise<void>,
) {
  const target = new URL(creditDatabase ?? '');
  if (
    baseURL !== 'http://localhost:3100' ||
    target.protocol !== 'postgresql:' ||
    target.host !== '127.0.0.1:54341' ||
    target.pathname !== '/pt_credit_fixture' ||
    target.search ||
    target.hash ||
    process.env['DATABASE_URL'] !== creditDatabase
  )
    throw new Error('Expected only the isolated credit fixture');
  const client = new Client({ connectionString: creditDatabase });
  const id = randomUUID();
  const session = randomBytes(32).toString('hex');
  const now = Date.now();
  await client.connect();
  try {
    await awaitExportWindow(client, 5);
    await client.query(
      'INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)',
      [id, `${id}@example.invalid`, 'fixture', now],
    );
    await client.query(
      "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'pack-3','active',$3,$4)",
      [randomUUID(), id, now - 1000, now + 86_400_000],
    );
    await client.query(
      'INSERT INTO sessions (id,token,user_id,created_at,expires_at) VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), session, id, now, now + 3600_000],
    );
    await page
      .context()
      .addCookies([{ name: 'pt_session', value: session, url: baseURL, httpOnly: true }]);
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
    );
    await exercise(
      async () =>
        (
          await client.query(
            'SELECT product,credit_cost,status FROM export_transactions WHERE user_id=$1 ORDER BY created_at',
            [id],
          )
        ).rows,
    );
  } finally {
    try {
      await page.context().clearCookies();
      await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await client.query('DELETE FROM export_transactions WHERE user_id=$1', [id]);
      await client.query('DELETE FROM export_credits WHERE user_id=$1', [id]);
      await client.query('DELETE FROM subscriptions WHERE user_id=$1', [id]);
      await client.query('DELETE FROM users WHERE id=$1', [id]);
    } finally {
      await client.end();
    }
  }
}
