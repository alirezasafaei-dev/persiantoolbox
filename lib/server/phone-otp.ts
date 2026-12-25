import { randomInt, randomUUID } from 'node:crypto';
import { query, withTransaction } from './db';
import { purgeLegacySessionCache } from './sessions';
import { enqueueSecurityEmail } from './security-email';
import { hashPassword, verifyPassword } from './passwords';
import { phoneOtpEnabled, sendPhoneOtp } from './transactional-sms';

type Purpose = 'login' | 'attach';
type Challenge = {
  id: string;
  purpose: Purpose;
  phone: string;
  user_id: string | null;
  password_hash: string | null;
  code_hash: string | null;
  expires_at: number | string;
  attempts: number;
  consumed_at: number | string | null;
};

export async function requestPhoneChallenge(
  purpose: Purpose,
  phone: string,
  user?: { id: string; passwordHash: string },
) {
  const id = randomUUID();
  const now = Date.now();
  await withTransaction(async (tx) => {
    await tx('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `pt-phone:${purpose}:${phone}`,
    ]);
    await tx(
      'UPDATE phone_challenges SET consumed_at = $1 WHERE phone = $2 AND purpose = $3 AND consumed_at IS NULL',
      [now, phone, purpose],
    );
    await tx(
      `INSERT INTO phone_challenges (id, purpose, phone, user_id, password_hash, created_at, expires_at, available_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $6)`,
      [id, purpose, phone, user?.id ?? null, user?.passwordHash ?? null, now, now + 5 * 60 * 1000],
    );
  });
  return id;
}

export async function processPhoneChallenge(): Promise<boolean> {
  if (!phoneOtpEnabled()) {
    return false;
  }
  const now = Date.now();
  await query('DELETE FROM phone_challenges WHERE expires_at <= $1', [now]);
  const result = await query<Challenge>(
    `UPDATE phone_challenges SET delivery_attempts = delivery_attempts + 1, available_at = $1
     WHERE id = (SELECT id FROM phone_challenges WHERE available_at <= $2 AND expires_at > $2
     AND consumed_at IS NULL AND code_hash IS NULL AND delivery_attempts < 2
     ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, purpose, phone, user_id, password_hash, expires_at, attempts, consumed_at`,
    [now + 60_000, now],
  );
  const challenge = result.rows[0];
  if (!challenge) {
    return false;
  }
  const eligible =
    challenge.purpose === 'login'
      ? await query<{ id: string; password_hash: string }>(
          `SELECT id, password_hash FROM users WHERE verified_phone = $1 AND role = 'user'`,
          [challenge.phone],
        )
      : await query<{ id: string; password_hash: string }>(
          'SELECT id, password_hash FROM users WHERE id = $1 AND password_hash = $2 AND NOT EXISTS (SELECT 1 FROM users WHERE verified_phone = $3 AND id <> $1)',
          [challenge.user_id, challenge.password_hash, challenge.phone],
        );
  const user = eligible.rows[0];
  if (!user) {
    await query('UPDATE phone_challenges SET consumed_at = $1 WHERE id = $2', [now, challenge.id]);
    return true;
  }
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const issued = await query(
    'UPDATE phone_challenges SET code_hash = $1, user_id = $2, password_hash = $3 WHERE id = $4 AND consumed_at IS NULL AND expires_at > $5',
    [await hashPassword(code), user.id, user.password_hash, challenge.id, Date.now()],
  );
  if (!issued.rowCount) {
    return true;
  }
  // Store hash before delivery. An ambiguous delivery cannot cause endless fresh sends.
  await sendPhoneOtp(challenge.phone, code);
  return true;
}

export async function verifyPhoneChallenge(
  id: string,
  code: string,
  purpose: Purpose,
  authenticatedUserId?: string,
) {
  let revoked: string[] = [];
  const result = await withTransaction(async (tx) => {
    const initial = await tx<Challenge>('SELECT * FROM phone_challenges WHERE id = $1', [id]);
    const preview = initial.rows[0];
    if (
      !preview?.user_id ||
      preview.purpose !== purpose ||
      (purpose === 'attach' && preview.user_id !== authenticatedUserId)
    ) {
      return null;
    }
    const user = await tx<{
      id: string;
      password_hash: string;
      verified_phone: string | null;
      role: string;
      email: string;
    }>(
      'SELECT id, password_hash, verified_phone, role, email FROM users WHERE id = $1 FOR UPDATE',
      [preview.user_id],
    );
    const account = user.rows[0];
    if (
      !account ||
      account.password_hash !== preview.password_hash ||
      (purpose === 'login' && (account.verified_phone !== preview.phone || account.role !== 'user'))
    ) {
      return null;
    }
    const current = await tx<Challenge>('SELECT * FROM phone_challenges WHERE id = $1 FOR UPDATE', [
      id,
    ]);
    const challenge = current.rows[0];
    if (
      !challenge?.code_hash ||
      challenge.consumed_at !== null ||
      challenge.attempts >= 5 ||
      Number(challenge.expires_at) <= Date.now()
    ) {
      return null;
    }
    const valid = await verifyPassword(code, challenge.code_hash);
    if (!valid) {
      await tx('UPDATE phone_challenges SET attempts = attempts + 1 WHERE id = $1', [id]);
      return null;
    }
    await tx('UPDATE phone_challenges SET consumed_at = $1 WHERE id = $2', [Date.now(), id]);
    if (purpose === 'attach') {
      await tx('UPDATE users SET verified_phone = $1 WHERE id = $2', [challenge.phone, account.id]);
      await tx('DELETE FROM phone_challenges WHERE user_id = $1 AND id <> $2', [account.id, id]);
      const sessions = await tx<{ token: string }>(
        'DELETE FROM sessions WHERE user_id = $1 RETURNING token',
        [account.id],
      );
      revoked = sessions.rows.map((session) => session.token);
      await enqueueSecurityEmail(tx, account.email, 'phone', account.id);
    }
    return { id: account.id, passwordHash: account.password_hash, phone: challenge.phone };
  });
  await purgeLegacySessionCache(revoked);
  return result;
}
