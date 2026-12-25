import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { enqueuePasswordRecovery } from '@/lib/server/password-recovery-queue';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import {
  transactionalEmailAllowedFor,
  transactionalEmailEnabled,
} from '@/lib/server/transactional-email';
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
  if (!transactionalEmailEnabled()) {
    return NextResponse.json(
      { ok: false, error: 'سرویس بازیابی در حال حاضر در دسترس نیست.' },
      { status: 503 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const rawEmail = body && typeof body === 'object' && 'email' in body ? body.email : null;
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: 'ایمیل معتبر وارد کنید.' }, { status: 400 });
  }

  if (!transactionalEmailAllowedFor(email)) {
    return NextResponse.json(
      { ok: false, error: 'سرویس ایمیل در حال آزمایش است.' },
      { status: 503 },
    );
  }
  try {
    const identity = createHash('sha256').update(email).digest('hex');
    const address = await rateLimit(`auth:forgot-password:address:${identity}`, {
      limit: 3,
      windowMs: 15 * 60 * 1000,
    });
    const ip = await rateLimit(makeRateLimitKey('auth:forgot-password', request), {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!address.allowed || !ip.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
        { status: 429 },
      );
    }
    await enqueuePasswordRecovery(email);
    return NextResponse.json(
      {
        ok: true,
        message:
          'درخواست ثبت شد. اگر این ایمیل به حساب شما متصل باشد، پیام بازیابی ارسال خواهد شد.',
      },
      { status: 202 },
    );
  } catch {
    logger.error('Password recovery request failed');
    return NextResponse.json(
      { ok: false, error: 'سرویس بازیابی در حال حاضر در دسترس نیست.' },
      { status: 503 },
    );
  }
}
