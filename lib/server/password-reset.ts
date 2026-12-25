import { createHash, randomBytes } from 'node:crypto';
import { withTransaction } from './db';
import { enqueueSecurityEmail } from './security-email';
import { purgeLegacySessionCache } from './sessions';
import { hashPassword } from './passwords';

const TOKEN_EXPIRY_MS = 30 * 60 * 1000;
const INVALID_TOKEN = 'لینک بازیابی نامعتبر یا منقضی شده است.';

function digest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createPasswordResetToken(
  userId: string,
  email: string,
): Promise<string | null> {
  const token = randomBytes(32).toString('hex');
  return withTransaction(async (tx) => {
    const user = await tx('SELECT id FROM users WHERE id = $1 AND email = $2 FOR UPDATE', [
      userId,
      email,
    ]);
    if (!user.rowCount) {
      return null;
    }
    await tx(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash,
       expires_at = EXCLUDED.expires_at`,
      [userId, digest(token), Date.now() + TOKEN_EXPIRY_MS],
    );
    return token;
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ success: boolean; error: string }> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return { success: false, error: INVALID_TOKEN };
  }
  const tokenHash = digest(token);
  const passwordHash = await hashPassword(newPassword);
  let revoked: string[] = [];
  const result = await withTransaction(async (tx) => {
    // All credential mutations lock the user first, then consume the challenge.
    const current = await tx<{ user_id: string }>(
      'SELECT user_id FROM password_resets WHERE token_hash = $1',
      [tokenHash],
    );
    const userId = current.rows[0]?.user_id;
    if (!userId) {
      return { success: false, error: INVALID_TOKEN };
    }
    const account = await tx<{ email: string }>(
      'SELECT email FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    if (!account.rows[0]) {
      return { success: false, error: INVALID_TOKEN };
    }
    const consumed = await tx(
      'DELETE FROM password_resets WHERE user_id = $1 AND token_hash = $2 AND expires_at > $3 RETURNING user_id',
      [userId, tokenHash, Date.now()],
    );
    if (!consumed.rowCount) {
      return { success: false, error: INVALID_TOKEN };
    }
    await tx(
      'UPDATE users SET password_hash = $1, email_verified_at = COALESCE(email_verified_at, $3) WHERE id = $2',
      [passwordHash, userId, Date.now()],
    );
    const sessions = await tx<{ token: string }>(
      'DELETE FROM sessions WHERE user_id = $1 RETURNING token',
      [userId],
    );
    revoked = sessions.rows.map((session) => session.token);
    await enqueueSecurityEmail(tx, account.rows[0].email, 'password', userId);
    return { success: true, error: '' };
  });
  await purgeLegacySessionCache(revoked);
  return result;
}
