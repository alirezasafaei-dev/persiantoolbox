import { randomBytes, randomUUID } from 'node:crypto';
import { query, withTransaction } from './db';
import { redisDel } from './redis';

type Session = {
  id: string;
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
};

type SessionRow = {
  id: string;
  token: string;
  user_id: string;
  created_at: number | string;
  expires_at: number | string;
};

const FALLBACK_TTL_DAYS = 7;

function resolveSessionTtlDays() {
  const rawValue = Number(process.env['SESSION_TTL_DAYS'] ?? String(FALLBACK_TTL_DAYS));
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return FALLBACK_TTL_DAYS;
  }
  return rawValue;
}

const SESSION_TTL_DAYS = resolveSessionTtlDays();
export const SESSION_TTL_SECONDS = Math.round(SESSION_TTL_DAYS * 24 * 60 * 60);

const SESSION_CACHE_PREFIX = 'session:';

function mapSession(row: SessionRow): Session {
  return {
    id: row.id,
    token: row.token,
    userId: row.user_id,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
  };
}

function generateToken(): string {
  return randomBytes(32).toString('hex');
}

export async function createSession(
  userId: string,
  expectedPasswordHash?: string,
  expectedPhone?: string,
): Promise<Session> {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;
  const session: Session = {
    id: randomUUID(),
    token: generateToken(),
    userId,
    createdAt: now,
    expiresAt,
  };
  const insert =
    'INSERT INTO sessions (id, token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)';
  const params = [session.id, session.token, session.userId, session.createdAt, session.expiresAt];
  if (expectedPasswordHash === undefined) {
    await query(insert, params);
  } else {
    await withTransaction(async (tx) => {
      const current = await tx(
        expectedPhone
          ? `SELECT id FROM users WHERE id = $1 AND password_hash = $2 AND verified_phone = $3 AND role = 'user' FOR UPDATE`
          : 'SELECT id FROM users WHERE id = $1 AND password_hash = $2 FOR UPDATE',
        expectedPhone
          ? [userId, expectedPasswordHash, expectedPhone]
          : [userId, expectedPasswordHash],
      );
      if (!current.rowCount) {
        throw new Error('AUTH_CREDENTIAL_CHANGED');
      }
      await tx(insert, params);
    });
  }
  return session;
}

export async function getSessionByToken(token: string): Promise<Session | null> {
  // PostgreSQL is authoritative for session revocation, including password resets.
  const result = await query<SessionRow>(
    'SELECT id, token, user_id, created_at, expires_at FROM sessions WHERE token = $1 LIMIT 1',
    [token],
  );
  if (result.rowCount === 0) {
    return null;
  }
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const session = mapSession(row);
  if (session.expiresAt < Date.now()) {
    await deleteSession(token);
    return null;
  }

  return session;
}

export async function deleteSession(token: string): Promise<void> {
  await query('DELETE FROM sessions WHERE token = $1', [token]);
  await redisDel(`${SESSION_CACHE_PREFIX}${token}`);
}

export async function purgeLegacySessionCache(tokens: string[]): Promise<void> {
  // Best effort: successful database revocation remains authoritative even if Redis is unavailable.
  await Promise.allSettled(tokens.map((token) => redisDel(`${SESSION_CACHE_PREFIX}${token}`)));
}
