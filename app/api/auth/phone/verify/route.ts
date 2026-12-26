import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { isSameOrigin } from '@/lib/server/csrf';
import { createSessionResponse, getUserFromRequest } from '@/lib/server/auth';
import { normalizeOtp } from '@/lib/server/phone-normalization';
import { phoneOtpEnabled } from '@/lib/server/transactional-sms';
import { verifyPhoneChallenge } from '@/lib/server/phone-otp';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('auth') || !phoneOtpEnabled()) {
    return NextResponse.json({ ok: false, error: 'تأیید شماره در دسترس نیست.' }, { status: 503 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'مبدأ نامعتبر است.' }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    purpose?: unknown;
    challengeId?: unknown;
    code?: unknown;
  } | null;
  const code = normalizeOtp(body?.code);
  const id = body?.challengeId;
  const purpose = body?.purpose;
  if (
    !code ||
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) ||
    (purpose !== 'login' && purpose !== 'attach')
  ) {
    return NextResponse.json({ ok: false, error: 'کد یا درخواست نامعتبر است.' }, { status: 400 });
  }
  try {
    const ip = await rateLimit(makeRateLimitKey('auth:phone-verify', request), {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    const challenge = await rateLimit(`auth:phone:challenge:${id}`, {
      limit: 5,
      windowMs: 5 * 60 * 1000,
    });
    if (!ip.allowed || !challenge.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد تلاش‌ها بیش از حد مجاز است.' },
        { status: 429 },
      );
    }
    const user = purpose === 'attach' ? await getUserFromRequest(request) : null;
    const verified = await verifyPhoneChallenge(id, code, purpose, user?.id);
    if (!verified) {
      return NextResponse.json(
        { ok: false, error: 'کد نامعتبر یا منقضی شده است.' },
        { status: 401 },
      );
    }
    if (purpose === 'login') {
      return await createSessionResponse(verified.id, verified.passwordHash, verified.phone);
    }
    return NextResponse.json({
      ok: true,
      message: 'شماره تأیید شد. برای ادامه دوباره وارد حساب شوید.',
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'تأیید شماره انجام نشد.' }, { status: 503 });
  }
}
