import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { isSameOrigin } from '@/lib/server/csrf';
import { getUserFromRequest } from '@/lib/server/auth';
import { normalizeIranianPhone } from '@/lib/server/phone-normalization';
import { phoneOtpAllowedFor, phoneOtpEnabled } from '@/lib/server/transactional-sms';
import { requestPhoneChallenge } from '@/lib/server/phone-otp';
import { verifyPassword } from '@/lib/server/passwords';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('auth') || !phoneOtpEnabled()) {
    return NextResponse.json({ ok: false, error: 'ورود پیامکی در دسترس نیست.' }, { status: 503 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'مبدأ نامعتبر است.' }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    purpose?: unknown;
    phone?: unknown;
    password?: unknown;
  } | null;
  const purpose = body?.purpose;
  const phone = normalizeIranianPhone(body?.phone);
  if (!phone || (purpose !== 'login' && purpose !== 'attach')) {
    return NextResponse.json(
      { ok: false, error: 'شماره موبایل یا درخواست نامعتبر است.' },
      { status: 400 },
    );
  }
  if (!phoneOtpAllowedFor(phone)) {
    return NextResponse.json(
      { ok: false, error: 'سرویس پیامک در حال آزمایش است.' },
      { status: 503 },
    );
  }
  try {
    const target = createHash('sha256').update(phone).digest('hex');
    const cooldown = await rateLimit(`auth:phone:cooldown:${target}`, {
      limit: 1,
      windowMs: 60_000,
    });
    const destination = await rateLimit(`auth:phone:destination:${target}`, {
      limit: 5,
      windowMs: 3600000,
    });
    const ip = await rateLimit(makeRateLimitKey('auth:phone-request', request), {
      limit: 10,
      windowMs: 3600000,
    });
    if (!cooldown.allowed || !destination.allowed || !ip.allowed) {
      return NextResponse.json(
        { ok: false, error: 'لطفاً برای درخواست دوباره صبر کنید.' },
        { status: 429 },
      );
    }
    const user = purpose === 'attach' ? await getUserFromRequest(request) : null;
    if (purpose === 'attach') {
      const account = user
        ? await rateLimit(`auth:phone:account:${user.id}`, { limit: 3, windowMs: 3600000 })
        : null;
      if (
        !user ||
        !account?.allowed ||
        typeof body?.password !== 'string' ||
        body.password.length > 256 ||
        !(await verifyPassword(body.password, user.passwordHash))
      ) {
        return NextResponse.json(
          { ok: false, error: 'برای اتصال شماره، نشست و رمز عبور معتبر لازم است.' },
          { status: 401 },
        );
      }
    }
    const challengeId = await requestPhoneChallenge(purpose, phone, user ?? undefined);
    return NextResponse.json(
      { ok: true, challengeId, message: 'درخواست ثبت شد. در صورت امکان، کد تأیید ارسال می‌شود.' },
      { status: 202 },
    );
  } catch {
    return NextResponse.json({ ok: false, error: 'ثبت درخواست انجام نشد.' }, { status: 503 });
  }
}
