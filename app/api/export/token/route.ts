import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { isSameOrigin } from '@/lib/server/csrf';
import { getUserFromRequest } from '@/lib/server/auth';
import { signExportToken, createExportTokenPayload } from '@/lib/server/export-token';
import {
  checkCredits,
  reserveCredit,
  confirmExport,
  cancelReservation,
} from '@/lib/server/credit-metering';
import { isExportProduct } from '@/lib/export-products';
import { logger } from '@/lib/server/logger';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('checkout')) {
    return disabledApiResponse('checkout');
  }

  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر است.' }, { status: 403 });
  }

  const rateLimitKey = makeRateLimitKey('export:token', request);
  const rateLimitResult = await rateLimit(rateLimitKey, { limit: 10, windowMs: 60_000 });
  if (!rateLimitResult.allowed) {
    return NextResponse.json(
      { ok: false, error: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
      {
        status: 429,
        headers: {
          'Retry-After': Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000).toString(),
          'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
          'X-RateLimit-Reset': rateLimitResult.resetAt.toString(),
        },
      },
    );
  }

  const user = await getUserFromRequest(request);
  if (!user?.id) {
    return NextResponse.json(
      { ok: false, error: 'برای دریافت خروجی حرفه‌ای باید وارد شوید.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const { product } = (body ?? {}) as { product?: unknown };

  if (typeof product !== 'string' || !isExportProduct(product)) {
    return NextResponse.json({ ok: false, error: 'محصول نامعتبر است.' }, { status: 400 });
  }

  const creditCheck = await checkCredits(user.id, product);

  if (!creditCheck.allowed) {
    logger.info('Export denied: credits exhausted', {
      userId: user.id,
      product,
      monthlyUsed: creditCheck.monthlyUsed,
      monthlyLimit: creditCheck.monthlyLimit,
    });

    return NextResponse.json({
      ok: false,
      error: creditCheck.error,
      creditsRemaining: creditCheck.creditsRemaining,
      upgradeUrl: creditCheck.upgradeUrl ?? '/pricing',
      topUpUrl: '/pricing',
    });
  }

  let reservation: Awaited<ReturnType<typeof reserveCredit>> | undefined;
  try {
    if (!creditCheck.retryToken) {
      reservation = await reserveCredit(user.id, product);
    }
  } catch (error) {
    // Another request can legitimately consume the last credit after the
    // initial balance check. Treat that as a normal denial, not a server crash.
    const message = error instanceof Error ? error.message : '';
    if (
      [
        'Monthly credit limit exceeded',
        'Daily credit limit exceeded',
        'No active subscription',
      ].includes(message)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: 'اعتبار یا دسترسی خروجی تغییر کرده است. لطفاً وضعیت حساب را بررسی کنید.',
          creditsRemaining:
            error instanceof Error &&
            'creditsRemaining' in error &&
            typeof error.creditsRemaining === 'number'
              ? error.creditsRemaining
              : 0,
          upgradeUrl: '/pricing',
        },
        { status: 409 },
      );
    }
    throw error;
  }

  try {
    const payload = createExportTokenPayload(user.id, product);
    const token = signExportToken(payload);
    return NextResponse.json({
      ok: true,
      token,
      expiresAt: new Date(payload.expiresAt).toISOString(),
      creditsRemaining: reservation?.creditsRemaining ?? creditCheck.creditsRemaining,
      ...(reservation ? { reservationId: reservation.reservationId } : { retry: true }),
    });
  } catch {
    if (reservation) {
      // An unavailable database is reconciled by the bounded stale-hold cleanup.
      await cancelReservation(reservation.reservationId, user.id).catch(() => false);
    }
    return NextResponse.json(
      { ok: false, error: 'صدور مجوز خروجی امکان‌پذیر نشد. کمی بعد دوباره تلاش کنید.' },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request) {
  if (!isFeatureEnabled('checkout')) {
    return disabledApiResponse('checkout');
  }

  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر است.' }, { status: 403 });
  }

  const user = await getUserFromRequest(request);
  if (!user?.id) {
    return NextResponse.json(
      { ok: false, error: 'برای مدیریت خروجی باید وارد شوید.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'بدنه درخواست نامعتبر است.' }, { status: 400 });
  }

  const { reservationId, action } = (body ?? {}) as { reservationId?: unknown; action?: unknown };

  if (
    typeof reservationId !== 'string' ||
    !reservationId.trim() ||
    reservationId.length > 128 ||
    !action
  ) {
    return NextResponse.json(
      { ok: false, error: 'فیلدهای الزامی وارد نشده‌اند.' },
      { status: 400 },
    );
  }

  if (action !== 'confirm' && action !== 'cancel') {
    return NextResponse.json({ ok: false, error: 'عملیات نامعتبر است.' }, { status: 400 });
  }
  const settled =
    action === 'confirm'
      ? await confirmExport(reservationId, user.id)
      : await cancelReservation(reservationId, user.id);
  return settled
    ? NextResponse.json({ ok: true })
    : NextResponse.json(
        { ok: false, error: 'وضعیت رزرو تغییر کرده یا معتبر نیست. مانده اعتبار را بررسی کنید.' },
        { status: 409 },
      );
}
