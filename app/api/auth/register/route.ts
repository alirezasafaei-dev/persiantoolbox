import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { enqueueEmailIdentity } from '@/lib/server/email-identity';
import { hashPassword } from '@/lib/server/passwords';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import {
  transactionalEmailAllowedFor,
  transactionalEmailEnabled,
} from '@/lib/server/transactional-email';
import { validatePassword } from '@/components/features/monetization/account-utils';
import { logger } from '@/lib/server/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return disabledApiResponse('auth');
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, errors: ['درخواست از مبدأ نامعتبر است.'] },
      { status: 403 },
    );
  }
  if (!transactionalEmailEnabled()) {
    return NextResponse.json(
      { ok: false, errors: ['ثبت‌نام در حال حاضر در دسترس نیست.'] },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
  } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' ||
    password.length > 256 ||
    validatePassword(password)
  ) {
    return NextResponse.json(
      { ok: false, errors: ['ایمیل معتبر و رمز عبور قوی وارد کنید.'] },
      { status: 400 },
    );
  }
  if (!transactionalEmailAllowedFor(email)) {
    return NextResponse.json(
      { ok: false, errors: ['سرویس ایمیل در حال آزمایش است.'] },
      { status: 503 },
    );
  }
  try {
    const identity = createHash('sha256').update(email).digest('hex');
    const address = await rateLimit(`auth:register:address:${identity}`, {
      limit: 3,
      windowMs: 3600000,
    });
    const ip = await rateLimit(makeRateLimitKey('auth:register', request), {
      limit: 5,
      windowMs: 3600000,
    });
    if (!address.allowed || !ip.allowed) {
      return NextResponse.json(
        { ok: false, errors: ['تعداد درخواست‌ها بیش از حد مجاز است.'] },
        { status: 429 },
      );
    }
    await enqueueEmailIdentity('register', email, await hashPassword(password));
    return NextResponse.json({ ok: true, pendingVerification: true }, { status: 202 });
  } catch {
    logger.error('Registration request failed');
    return NextResponse.json({ ok: false, errors: ['خطا در ثبت درخواست.'] }, { status: 503 });
  }
}
