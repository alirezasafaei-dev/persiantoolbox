import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { query, withTransaction } from './db';
import { enqueueSecurityEmail } from './security-email';
import { purgeLegacySessionCache } from './sessions';
import { verifyPassword } from './passwords';
import { createSignupGiftInTransaction } from './trial';
import { sendIdentityEmail, transactionalEmailEnabled } from './transactional-email';

type Purpose = 'register' | 'change';
type IdentityRequest = {
  id: string;
  purpose: Purpose;
  email: string;
  user_id: string | null;
  password_hash: string;
};
type Challenge = Omit<IdentityRequest, 'id'> & { expires_at: string | number };

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function enqueueEmailIdentity(
  purpose: Purpose,
  email: string,
  passwordHash: string,
  userId: string | null = null,
) {
  const now = Date.now();
  await query(
    `INSERT INTO identity_email_requests (id, purpose, email, user_id, password_hash, created_at, available_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6)`,
    [randomUUID(), purpose, email, userId, passwordHash, now],
  );
}

export async function processEmailIdentity(): Promise<boolean> {
  if (!transactionalEmailEnabled()) {
    return false;
  }
  const now = Date.now();
  await query('DELETE FROM identity_email_challenges WHERE expires_at <= $1', [now]);
  await query(
    'DELETE FROM identity_email_requests WHERE created_at < $1 OR (attempts >= 3 AND available_at <= $2)',
    [now - 15 * 60 * 1000, now],
  );
  const result = await query<IdentityRequest>(
    `UPDATE identity_email_requests SET attempts = attempts + 1, available_at = $1
     WHERE id = (SELECT id FROM identity_email_requests WHERE available_at <= $2
     ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, purpose, email, user_id, password_hash`,
    [now + 5 * 60 * 1000, now],
  );
  const job = result.rows[0];
  if (!job) {
    return false;
  }

  const eligible = await query(
    job.purpose === 'register'
      ? 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = $1)'
      : 'SELECT 1 FROM users WHERE id = $2 AND password_hash = $3 AND NOT EXISTS (SELECT 1 FROM users WHERE email = $1 AND id <> $2)',
    job.purpose === 'register' ? [job.email] : [job.email, job.user_id, job.password_hash],
  );
  if (eligible.rowCount) {
    const token = randomBytes(32).toString('hex');
    await query(
      `INSERT INTO identity_email_challenges (token_hash, purpose, email, user_id, password_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        hashToken(token),
        job.purpose,
        job.email,
        job.user_id,
        job.password_hash,
        now + 30 * 60 * 1000,
      ],
    );
    await sendIdentityEmail(job.email, token, job.purpose);
  }
  await query('DELETE FROM identity_email_requests WHERE id = $1', [job.id]);
  return true;
}

export async function confirmEmailIdentity(token: string, password: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return false;
  }
  const digest = hashToken(token);
  const initial = await query<Challenge>(
    'SELECT purpose, email, user_id, password_hash, expires_at FROM identity_email_challenges WHERE token_hash = $1 AND expires_at > $2',
    [digest, Date.now()],
  );
  const challenge = initial.rows[0];
  if (!challenge || !(await verifyPassword(password, challenge.password_hash))) {
    return false;
  }

  let revoked: string[] = [];
  const result = await withTransaction(async (tx) => {
    let priorEmail: string | undefined;
    if (challenge.user_id) {
      const current = await tx<{ email: string }>(
        'SELECT email FROM users WHERE id = $1 AND password_hash = $2 FOR UPDATE',
        [challenge.user_id, challenge.password_hash],
      );
      if (!current.rows[0]) {
        return false;
      }
      priorEmail = current.rows[0].email;
    }
    const consumed = await tx(
      'DELETE FROM identity_email_challenges WHERE token_hash = $1 AND expires_at > $2 RETURNING token_hash',
      [digest, Date.now()],
    );
    if (!consumed.rowCount) {
      return false;
    }

    const now = Date.now();
    if (challenge.purpose === 'register') {
      const userId = randomUUID();
      const inserted = await tx(
        `INSERT INTO users (id, email, password_hash, created_at, role, email_verified_at)
         VALUES ($1, $2, $3, $4, 'user', $4) ON CONFLICT (email) DO NOTHING RETURNING id`,
        [userId, challenge.email, challenge.password_hash, now],
      );
      if (!inserted.rowCount) {
        return false;
      }
      const claim = await tx(
        'INSERT INTO signup_gift_claims (identity, claimed_at) VALUES (pt_signup_gift_identity($1), $2) ON CONFLICT DO NOTHING RETURNING identity',
        [challenge.email, now],
      );
      if (claim.rowCount) {
        await createSignupGiftInTransaction(tx, userId);
      }
    } else {
      const userId = challenge.user_id;
      if (!userId || !priorEmail) {
        return false;
      }
      await tx('UPDATE users SET email = $1, email_verified_at = $2 WHERE id = $3', [
        challenge.email,
        now,
        userId,
      ]);
      // Mark a changed address for users who already received the signup gift.
      await tx(
        "INSERT INTO signup_gift_claims (identity, claimed_at) SELECT pt_signup_gift_identity($1), $2 WHERE EXISTS (SELECT 1 FROM subscriptions WHERE user_id = $3 AND plan_id = 'trial') ON CONFLICT DO NOTHING",
        [challenge.email, now, userId],
      );
      await tx('DELETE FROM password_resets WHERE user_id = $1', [userId]);
      const sessions = await tx<{ token: string }>(
        'DELETE FROM sessions WHERE user_id = $1 RETURNING token',
        [userId],
      );
      revoked = sessions.rows.map((session) => session.token);
      await enqueueSecurityEmail(tx, priorEmail, 'email', userId);
      await tx('DELETE FROM identity_email_challenges WHERE user_id = $1', [userId]);
    }
    return true;
  });
  await purgeLegacySessionCache(revoked);
  return result;
}
