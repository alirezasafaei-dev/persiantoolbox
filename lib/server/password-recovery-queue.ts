import { randomUUID } from 'node:crypto';
import { query } from './db';
import { findUserByEmail } from './users';
import { createPasswordResetToken } from './password-reset';
import { sendPasswordRecoveryEmail, transactionalEmailEnabled } from './transactional-email';

export async function enqueuePasswordRecovery(email: string): Promise<void> {
  const now = Date.now();
  await query(
    'INSERT INTO password_reset_requests (id, email, created_at, available_at) VALUES ($1, $2, $3, $3)',
    [randomUUID(), email, now],
  );
}

export async function processPasswordRecovery(): Promise<boolean> {
  if (!transactionalEmailEnabled()) {
    return false;
  }
  const now = Date.now();
  // Retain requests briefly, and never retry indefinitely.
  await query(
    'DELETE FROM password_reset_requests WHERE created_at < $1 OR (attempts >= 3 AND available_at <= $2)',
    [now - 15 * 60 * 1000, now],
  );
  const result = await query<{ id: string; email: string }>(
    `UPDATE password_reset_requests SET attempts = attempts + 1, available_at = $1
     WHERE id = (SELECT id FROM password_reset_requests WHERE available_at <= $2
       ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, email`,
    [now + 5 * 60 * 1000, now],
  );
  const job = result.rows[0];
  if (!job) {
    return false;
  }
  const user = await findUserByEmail(job.email);
  if (user) {
    const token = await createPasswordResetToken(user.id, user.email);
    if (token) {
      await sendPasswordRecoveryEmail(user.email, token);
    }
  }
  await query('DELETE FROM password_reset_requests WHERE id = $1', [job.id]);
  return true;
}
