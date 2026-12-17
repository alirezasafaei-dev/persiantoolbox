import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { getUserFromRequest } from '@/lib/server/auth';
import { isSameOrigin } from '@/lib/server/csrf';
import { validateObject, commonSchemas } from '@/lib/server/validation';
import { logger } from '@/lib/server/logger';
import { getPlanByIdAsync } from '@/lib/server/subscriptionPlans';
import type { PlanId } from '@/lib/subscriptionPlans';
import { createPaymentCheckout } from '@/lib/payments/payment-integration';
import { hasPaymentAwaitingFulfillment } from '@/lib/payments/payment-followup';
import { resolveSubscriptionConfirmUrl } from '@/lib/payments/payment-urls';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isFeatureEnabled('subscription')) {
    return disabledApiResponse('subscription');
  }

  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, errors: ['درخواست از مبدأ نامعتبر است.'] },
      { status: 403 },
    );
  }

  const rateLimitKey = makeRateLimitKey('subscription:checkout', request);
  const rateLimitResult = await rateLimit(rateLimitKey, { limit: 5, windowMs: 60_000 });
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

  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { ok: false, errors: ['برای خرید اشتراک باید وارد شوید.'] },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errors: ['بدنه درخواست نامعتبر است.'] }, { status: 400 });
  }

  const checkoutSchema = { planId: commonSchemas.name };
  const validation = validateObject(checkoutSchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { ok: false, errors: validation.errors.map((error) => error.message) },
      { status: 400 },
    );
  }

  const { planId } = validation.data as { planId: string };
  try {
    if (await hasPaymentAwaitingFulfillment(user.id)) {
      return NextResponse.json(
        {
          ok: false,
          code: 'PAYMENT_FOLLOWUP_REQUIRED',
          errors: [
            'پرداخت قبلی نیاز به بررسی دارد. دوباره پرداخت نکنید و وضعیت را در حساب پیگیری کنید.',
          ],
        },
        { status: 409 },
      );
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: 'PAYMENT_STATUS_UNAVAILABLE',
        errors: [
          'وضعیت پرداخت قابل بررسی نیست. خرید را ادامه ندهید و وضعیت را در حساب بررسی کنید.',
        ],
      },
      { status: 503 },
    );
  }

  const plan = await getPlanByIdAsync(planId as PlanId);
  if (!plan || !Number.isSafeInteger(plan.price) || plan.price <= 0) {
    return NextResponse.json({ ok: false, errors: ['طرح اشتراک نامعتبر است.'] }, { status: 400 });
  }

  try {
    const callbackUrl = resolveSubscriptionConfirmUrl(request.url);
    const { payment, checkoutUrl } = await createPaymentCheckout(
      user.id,
      plan.price,
      'zarinpal',
      `اشتراک ${plan.title}`,
      callbackUrl,
      {
        planId: plan.id,
        periodDays: plan.periodDays,
        priceSource: 'server-pricing',
      },
    );

    logger.info('Subscription checkout created', {
      userId: user.id,
      planId: plan.id,
      paymentId: payment.id,
    });
    return NextResponse.json({ ok: true, payUrl: checkoutUrl, checkoutUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'PAYMENT_FOLLOWUP_REQUIRED') {
      return NextResponse.json(
        {
          ok: false,
          code: message,
          errors: ['نشست پرداخت قبلی را در حساب خود ادامه دهید یا وضعیت آن را بررسی کنید.'],
        },
        { status: 409 },
      );
    }
    logger.error('Subscription checkout failed', { error: message, userId: user.id });
    return NextResponse.json(
      {
        ok: false,
        errors: [
          message === 'PAYMENT_GATEWAY_NOT_CONFIGURED'
            ? 'درگاه پرداخت موقتاً آماده نیست.'
            : 'خطا در ایجاد درخواست پرداخت.',
        ],
      },
      { status: message === 'PAYMENT_GATEWAY_NOT_CONFIGURED' ? 503 : 500 },
    );
  }
}
