import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { getSessionToken, getUserFromRequest } from '@/lib/server/auth';
import { verifyPassword, hashPassword } from '@/lib/server/passwords';
import { enqueueSecurityEmail } from '@/lib/server/security-email';
import { purgeLegacySessionCache } from '@/lib/server/sessions';
import { withTransaction } from '@/lib/server/db';
import { validatePassword } from '@/components/features/monetization/account-utils';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import { logger } from '@/lib/server/logger';
import { logApiEvent } from '@/lib/server/request-observability';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return disabledApiResponse('auth');
  }
  logApiEvent(request, { route: '/api/auth/change-password', event: 'request' });

  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر است.' }, { status: 403 });
  }

  const user = await getUserFromRequest(request);
  if (!user?.id) {
    return NextResponse.json(
      { ok: false, error: 'برای تغییر رمز عبور باید وارد شوید.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const { currentPassword, newPassword } = (body ?? {}) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  };

  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    !currentPassword ||
    !newPassword ||
    currentPassword.length > 256 ||
    newPassword.length > 256
  ) {
    return NextResponse.json(
      { ok: false, error: 'رمز عبور فعلی و جدید الزامی هستند.' },
      { status: 400 },
    );
  }

  const passwordError = validatePassword(newPassword);
  if (passwordError) {
    return NextResponse.json({ ok: false, error: passwordError }, { status: 400 });
  }

  if (currentPassword === newPassword) {
    return NextResponse.json(
      { ok: false, error: 'رمز عبور جدید باید با رمز فعلی متفاوت باشد.' },
      { status: 400 },
    );
  }

  const rateLimitKey = makeRateLimitKey('auth:change-password', request, user.id);
  const rateLimitResult = await rateLimit(rateLimitKey, {
    limit: 3,
    windowMs: 15 * 60 * 1000,
  });

  if (!rateLimitResult.allowed) {
    return NextResponse.json(
      { ok: false, error: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
      { status: 429 },
    );
  }

  try {
    const currentToken = getSessionToken(request);
    let revoked: string[] = [];
    const changed = await withTransaction(async (tx) => {
      const result = await tx<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1 FOR UPDATE',
        [user.id],
      );
      const row = result.rows[0];
      if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
        return false;
      }
      const active = await tx(
        'SELECT id FROM sessions WHERE token = $1 AND user_id = $2 AND expires_at > $3',
        [currentToken, user.id, Date.now()],
      );
      if (!active.rowCount) {
        return false;
      }
      const newHash = await hashPassword(newPassword);
      await tx('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, user.id]);
      await tx('DELETE FROM password_resets WHERE user_id = $1', [user.id]);
      const sessions = await tx<{ token: string }>(
        'DELETE FROM sessions WHERE user_id = $1 AND token <> $2 RETURNING token',
        [user.id, currentToken],
      );
      revoked = sessions.rows.map((session) => session.token);
      await enqueueSecurityEmail(tx, user.email, 'password', user.id);
      return true;
    });
    if (!changed) {
      return NextResponse.json(
        { ok: false, error: 'رمز عبور فعلی یا نشست معتبر نیست.' },
        { status: 401 },
      );
    }

    await purgeLegacySessionCache(revoked);
    logger.info('Password changed successfully', { userId: user.id });

    return NextResponse.json({
      ok: true,
      message: 'رمز عبور تغییر کرد و نشست‌های دیگر بسته شدند.',
    });
  } catch (error) {
    logger.error('Change password error', {
      error: error instanceof Error ? error.message : String(error),
      userId: user.id,
    });
    return NextResponse.json({ ok: false, error: 'خطا در تغییر رمز عبور.' }, { status: 500 });
  }
}
