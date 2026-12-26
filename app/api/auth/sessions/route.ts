import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { isSameOrigin } from '@/lib/server/csrf';
import { getSessionToken, getUserFromRequest } from '@/lib/server/auth';
import { enqueueSecurityEmail } from '@/lib/server/security-email';
import { purgeLegacySessionCache } from '@/lib/server/sessions';
import { query, withTransaction } from '@/lib/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ ok: false }, { status: 401, headers });
  }

  const result = await query<{
    id: string;
    created_at: number | string;
    expires_at: number | string;
    current: boolean;
  }>(
    'SELECT id, created_at, expires_at, token = $2 AS current FROM sessions WHERE user_id = $1 AND expires_at > $3 ORDER BY created_at DESC',
    [user.id, getSessionToken(request), Date.now()],
  );
  return NextResponse.json(
    {
      ok: true,
      sessions: result.rows.map((row) => ({
        id: row.id,
        createdAt: Number(row.created_at),
        expiresAt: Number(row.expires_at),
        current: row.current,
      })),
    },
    { headers },
  );
}

export async function DELETE(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false }, { status: 403, headers });
  }
  const user = await getUserFromRequest(request);
  const token = getSessionToken(request);
  if (!user || !token) {
    return NextResponse.json({ ok: false }, { status: 401, headers });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    others?: unknown;
  } | null;
  if (
    body?.others !== true &&
    (typeof body?.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.id))
  ) {
    return NextResponse.json({ ok: false }, { status: 400, headers });
  }
  const revoked = await withTransaction(async (tx) => {
    await tx('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    const current = await tx(
      'SELECT id FROM sessions WHERE user_id = $1 AND token = $2 AND expires_at > $3',
      [user.id, token, Date.now()],
    );
    if (!current.rowCount) {
      return null;
    }
    const result =
      body.others === true
        ? await tx<{ token: string }>(
            'DELETE FROM sessions WHERE user_id = $1 AND token <> $2 RETURNING token',
            [user.id, token],
          )
        : await tx<{ token: string }>(
            'DELETE FROM sessions WHERE user_id = $1 AND token <> $2 AND id = $3 RETURNING token',
            [user.id, token, body.id],
          );
    if (result.rowCount) {
      await enqueueSecurityEmail(tx, user.email, 'sessions', user.id);
    }
    return result.rows.map((session) => session.token);
  });
  if (revoked === null) {
    return NextResponse.json({ ok: false }, { status: 401, headers });
  }
  await purgeLegacySessionCache(revoked);
  return NextResponse.json({ ok: true, revoked: revoked.length }, { headers });
}
