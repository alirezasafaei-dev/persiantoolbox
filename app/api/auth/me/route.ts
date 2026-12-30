import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { logApiEvent } from '@/lib/server/request-observability';
import { getUserFromRequest } from '@/lib/server/auth';
import { getActiveSubscription } from '@/lib/subscriptions/subscription-manager';
import { hasPaymentAwaitingFulfillment } from '@/lib/payments/payment-followup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isFeatureEnabled('auth')) {
    return disabledApiResponse('auth');
  }
  logApiEvent(request, { route: '/api/auth/me', event: 'request' });

  try {
    const user = await getUserFromRequest(request);
    const include = new URL(request.url).searchParams.get('include');
    if (include === 'browser-storage') {
      // Only a local storage namespace. Never accepted for authentication or authorisation.
      const scope = user
        ? createHash('sha256').update(`finance:${user.id}`).digest('hex')
        : 'guest';
      return NextResponse.json(
        { ok: true, scope },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    if (!user) {
      return NextResponse.json({ ok: false, error: 'NOT_AUTHENTICATED' }, { status: 401 });
    }
    logApiEvent(request, {
      route: '/api/auth/me',
      event: 'response',
      status: 200,
      details: { userId: user.id },
    });
    const { passwordHash: _pw, ...safeUser } = user;
    void _pw;
    if (include !== 'subscription') {
      return NextResponse.json({ ok: true, user: safeUser });
    }

    // Authentication and subscription reads are independent: a lookup error is not an inactive plan.
    try {
      const [current, awaitingFulfillment] = await Promise.all([
        getActiveSubscription(user.id),
        hasPaymentAwaitingFulfillment(user.id),
      ]);
      const subscription = current
        ? {
            id: current.id,
            planId: current.planId,
            status: current.status,
            startedAt: Date.parse(current.startDate),
            expiresAt: Date.parse(current.endDate),
          }
        : null;
      if (
        subscription &&
        (!Number.isFinite(subscription.startedAt) || !Number.isFinite(subscription.expiresAt))
      ) {
        throw new Error('INVALID_SUBSCRIPTION_DATES');
      }
      return NextResponse.json(
        {
          ok: true,
          user: safeUser,
          subscription,
          subscriptionState: 'verified',
          awaitingFulfillment,
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    } catch {
      return NextResponse.json(
        { ok: true, user: safeUser, subscription: null, subscriptionState: 'unavailable' },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
  } catch (error) {
    logApiEvent(request, {
      route: '/api/auth/me',
      event: 'error',
      status: 500,
      details: { message: error instanceof Error ? error.message : 'UNKNOWN' },
    });
    return NextResponse.json(
      { ok: false, errors: ['خطا در دریافت اطلاعات کاربر.'] },
      { status: 500 },
    );
  }
}
