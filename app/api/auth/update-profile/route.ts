import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { getUserFromRequest } from '@/lib/server/auth';
import { enqueueEmailIdentity } from '@/lib/server/email-identity';
import { verifyPassword } from '@/lib/server/passwords';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import {
  transactionalEmailAllowedFor,
  transactionalEmailEnabled,
} from '@/lib/server/transactional-email';
import { logger } from '@/lib/server/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return disabledApiResponse('auth');
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر است.' }, { status: 403 });
  }
  if (!transactionalEmailEnabled()) {
    return NextResponse.json(
      { ok: false, error: 'تأیید ایمیل در حال حاضر در دسترس نیست.' },
      { status: 503 },
    );
  }
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'ابتدا وارد حساب شوید.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    currentPassword?: unknown;
  } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.currentPassword;
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' ||
    password.length > 256 ||
    !password
  ) {
    return NextResponse.json(
      { ok: false, error: 'ایمیل معتبر و رمز فعلی را وارد کنید.' },
      { status: 400 },
    );
  }
  if (!transactionalEmailAllowedFor(email)) {
    return NextResponse.json(
      { ok: false, error: 'سرویس ایمیل در حال آزمایش است.' },
      { status: 503 },
    );
  }
  try {
    const account = await rateLimit(`auth:email-change:account:${user.id}`, {
      limit: 3,
      windowMs: 3600000,
    });
    const ip = await rateLimit(makeRateLimitKey('auth:email-change', request), {
      limit: 10,
      windowMs: 3600000,
    });
    if (!account.allowed || !ip.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
        { status: 429 },
      );
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ ok: false, error: 'رمز عبور فعلی اشتباه است.' }, { status: 401 });
    }
    await enqueueEmailIdentity('change', email, user.passwordHash, user.id);
    return NextResponse.json(
      {
        ok: true,
        message: 'درخواست ثبت شد. در صورت امکان، لینک تأیید به ایمیل واردشده ارسال خواهد شد.',
      },
      { status: 202 },
    );
  } catch {
    logger.error('Email identity change request failed');
    return NextResponse.json({ ok: false, error: 'خطا در ثبت درخواست.' }, { status: 503 });
  }
}
