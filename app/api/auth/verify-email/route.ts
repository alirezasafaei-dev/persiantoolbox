import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { confirmEmailIdentity } from '@/lib/server/email-identity';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import { logger } from '@/lib/server/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return disabledApiResponse('auth');
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر است.' }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    token?: unknown;
    password?: unknown;
  } | null;
  if (
    typeof body?.token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(body.token) ||
    typeof body.password !== 'string' ||
    !body.password ||
    body.password.length > 256
  ) {
    return NextResponse.json(
      { ok: false, error: 'لینک تأیید یا رمز عبور نامعتبر است.' },
      { status: 400 },
    );
  }
  try {
    const ip = await rateLimit(makeRateLimitKey('auth:email-confirm', request), {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    const challenge = await rateLimit(
      `auth:email-confirm:challenge:${createHash('sha256').update(body.token).digest('hex')}`,
      { limit: 5, windowMs: 30 * 60 * 1000 },
    );
    if (!ip.allowed || !challenge.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد تلاش‌ها بیش از حد مجاز است.' },
        { status: 429 },
      );
    }
    if (!(await confirmEmailIdentity(body.token, body.password))) {
      return NextResponse.json(
        { ok: false, error: 'لینک تأیید یا رمز عبور نامعتبر است.' },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true, message: 'ایمیل تأیید شد. اکنون وارد حساب خود شوید.' });
  } catch {
    logger.error('Email confirmation failed');
    return NextResponse.json({ ok: false, error: 'تأیید ایمیل انجام نشد.' }, { status: 503 });
  }
}
