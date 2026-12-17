import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { getUserFromRequest } from '@/lib/server/auth';
import { isSameOrigin } from '@/lib/server/csrf';
import { logger } from '@/lib/server/logger';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import { getPaymentByAuthority, getPaymentById } from '@/lib/payments/payment-integration';
import { verifyPaymentCallback } from '@/lib/payments/payment-verification';
import { refreshSubscriptionPayment } from '@/lib/payments/subscription-payment-session';
import { resolveSiteUrl } from '@/lib/payments/payment-urls';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const pendingMessage = 'پرداخت هنوز در انتظار تأیید است.';

function validReference(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128;
}

function confirmationStatus(error: string | undefined): number {
  if (error === 'Payment not found') {
    return 404;
  }
  if (error === 'Payment pending' || error?.startsWith('Payment is')) {
    return 409;
  }
  return 402;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, errors: ['CSRF validation failed.'] }, { status: 403 });
  }

  const rateLimitKey = makeRateLimitKey('subscription:confirm', request);
  const rateLimitResult = await rateLimit(rateLimitKey, { limit: 10, windowMs: 60_000 });
  if (!rateLimitResult.allowed) {
    return NextResponse.json(
      { ok: false, errors: ['تعداد درخواست‌ها بیش از حد مجاز است.'] },
      {
        status: 429,
        headers: {
          'Retry-After': Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000).toString(),
        },
      },
    );
  }

  if (!isFeatureEnabled('subscription')) {
    return disabledApiResponse('subscription');
  }

  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { ok: false, errors: ['برای تأیید پرداخت باید وارد شوید.'] },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errors: ['بدنه درخواست نامعتبر است.'] }, { status: 400 });
  }

  const values = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const paymentId = values['paymentId'];
  const authority = values['authority'];
  if (!validReference(paymentId) && !validReference(authority)) {
    return NextResponse.json(
      { ok: false, errors: ['شناسه پرداخت یا Authority معتبر الزامی است.'] },
      { status: 400 },
    );
  }

  if (
    values['refresh'] === true &&
    (typeof paymentId !== 'string' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(paymentId))
  ) {
    return NextResponse.json({ ok: false, errors: ['شناسهٔ پرداخت الزامی است.'] }, { status: 400 });
  }
  const payment = validReference(authority)
    ? await getPaymentByAuthority(authority)
    : await getPaymentById(paymentId as string);
  if (!payment) {
    return NextResponse.json({ ok: false, errors: ['پرداخت یافت نشد.'] }, { status: 404 });
  }
  if (payment.userId !== user.id) {
    logger.warn('Subscription confirmation ownership mismatch', {
      userId: user.id,
      paymentId: payment.id,
    });
    return NextResponse.json({ ok: false, errors: ['دسترسی غیرمجاز.'] }, { status: 403 });
  }

  if (validReference(paymentId) && paymentId !== payment.id) {
    return NextResponse.json(
      { ok: false, errors: ['شناسه‌های پرداخت مطابقت ندارند.'] },
      { status: 400 },
    );
  }

  if (values['refresh'] === true) {
    const outcome = await refreshSubscriptionPayment(payment).catch(() => 'pending');
    return NextResponse.json(
      { ok: true, outcome },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const gatewayAuthority = validReference(authority) ? authority : payment.gatewayAuthority;
  if (!validReference(gatewayAuthority)) {
    return NextResponse.json(
      { ok: false, errors: ['Authority پرداخت یافت نشد.'] },
      { status: 400 },
    );
  }

  const result = await verifyPaymentCallback(
    gatewayAuthority,
    {
      Authority: gatewayAuthority,
      Status: 'OK',
    },
    undefined,
    payment,
  );

  if (!result.success) {
    logger.warn('Subscription confirmation failed', {
      userId: user.id,
      paymentId: payment.id,
      authority: gatewayAuthority,
      error: result.error,
    });
    return NextResponse.json(
      {
        ok: false,
        errors: [result.error === 'Payment pending' ? pendingMessage : 'تأیید پرداخت ناموفق بود.'],
      },
      { status: confirmationStatus(result.error) },
    );
  }

  logger.info('Subscription confirmed via lock-safe callback', {
    userId: user.id,
    paymentId: result.payment?.id,
  });
  return NextResponse.json({ ok: true, refId: result.payment?.gatewayRefId });
}

export async function GET(request: Request) {
  if (!isFeatureEnabled('subscription')) {
    return disabledApiResponse('subscription');
  }

  const { searchParams } = new URL(request.url);
  const authority = searchParams.get('Authority');
  const status = searchParams.get('Status');

  if (status && status !== 'OK') {
    return NextResponse.redirect(
      new URL(`/payments/failure?error=${encodeURIComponent(pendingMessage)}`, resolveSiteUrl()),
    );
  }

  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.redirect(new URL('/account?redirect=/subscription', resolveSiteUrl()));
  }

  if (!validReference(authority)) {
    return NextResponse.redirect(
      new URL('/payments/failure?error=Authority پرداخت نامعتبر است', resolveSiteUrl()),
    );
  }

  const payment = await getPaymentByAuthority(authority);
  if (!payment || payment.userId !== user.id) {
    logger.warn('GET subscription confirmation ownership mismatch', {
      userId: user.id,
      paymentId: payment?.id,
    });
    return NextResponse.redirect(
      new URL('/payments/failure?error=پرداخت یافت نشد', resolveSiteUrl()),
    );
  }

  const result = await verifyPaymentCallback(
    authority,
    {
      Authority: authority,
      Status: status ?? 'OK',
    },
    undefined,
    payment,
  );

  if (!result.success) {
    logger.warn('GET subscription confirm failed', {
      userId: user.id,
      authority,
      error: result.error,
    });
    const message = result.error === 'Payment pending' ? pendingMessage : 'تأیید پرداخت ناموفق';
    return NextResponse.redirect(
      new URL(`/payments/failure?error=${encodeURIComponent(message)}`, resolveSiteUrl()),
    );
  }

  logger.info('Subscription confirmed via lock-safe GET callback', {
    userId: user.id,
    paymentId: result.payment?.id,
  });
  return NextResponse.redirect(
    new URL(
      `/payments/success?paymentId=${encodeURIComponent(result.payment?.id ?? '')}`,
      resolveSiteUrl(),
    ),
  );
}
