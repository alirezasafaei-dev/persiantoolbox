import { randomUUID } from 'node:crypto';
import type { QueryResult, QueryResultRow } from 'pg';
import { query } from './db';
import { sendSecurityEmail, transactionalEmailEnabled } from './transactional-email';

type Kind = 'password' | 'email' | 'phone' | 'sessions' | 'test';
type Query = <R extends QueryResultRow = QueryResultRow>(
  sql: string,
  params?: unknown[],
) => Promise<QueryResult<R>>;

export async function enqueueSecurityEmail(tx: Query, email: string, kind: Kind, userId: string) {
  const id = randomUUID();
  await tx(
    'INSERT INTO security_email_events (id, email, kind, requested_by, created_at, available_at) VALUES ($1, $2, $3, $4, $5, $5)',
    [id, email, kind, userId, Date.now()],
  );
  return id;
}

export async function processSecurityEmail(): Promise<boolean> {
  if (!transactionalEmailEnabled()) {
    return false;
  }
  const now = Date.now();
  await query('DELETE FROM security_email_events WHERE created_at < $1', [now - 7 * 86400000]);
  const result = await query<{ id: string; email: string; kind: Kind }>(
    `UPDATE security_email_events SET attempts = attempts + 1, available_at = $1
     WHERE id = (SELECT id FROM security_email_events WHERE sent_at IS NULL AND attempts < 3 AND available_at <= $2
     ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id, email, kind`,
    [now + 5 * 60 * 1000, now],
  );
  const event = result.rows[0];
  if (!event) {
    return false;
  }
  await sendSecurityEmail(event.email, event.kind);
  await query('UPDATE security_email_events SET sent_at = $1 WHERE id = $2', [
    Date.now(),
    event.id,
  ]);
  return true;
}
