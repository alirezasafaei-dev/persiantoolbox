import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isFeatureEnabled } from '@/lib/features/availability';
import { disabledApiResponse } from '@/lib/server/feature-flags';
import { getUserFromRequest } from '@/lib/server/auth';
import { isSameOrigin } from '@/lib/server/csrf';
import { rateLimit } from '@/lib/server/rateLimit';
import { recoverSubscriptionPaymentHolds } from '@/lib/payments/subscription-payment-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  if (!isFeatureEnabled('subscription')) {
    return disabledApiResponse('subscription');
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, code: 'INVALID_ORIGIN' }, { status: 403, headers });
  }
  // Identity is exclusively derived from the authenticated session, never the body.
  const user = await getUserFromRequest(request);
  if (!user?.id) {
    return NextResponse.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401, headers });
  }
  try {
    // Do not expose or log a raw account identifier in the rate-limit key.
    const accountKey = createHash('sha256').update(user.id).digest('hex');
    const limit = await rateLimit(`subscription:recovery:${accountKey}`, {
      limit: 3,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, code: 'RATE_LIMITED' },
        {
          status: 429,
          headers: {
            ...headers,
            'Retry-After': Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000)).toString(),
          },
        },
      );
    }
    const result = await recoverSubscriptionPaymentHolds(user.id);
    if (result.busy) {
      return NextResponse.json(
        { ok: false, code: 'RECOVERY_IN_PROGRESS' },
        { status: 409, headers },
      );
    }
    return NextResponse.json({ ok: true, ...result }, { headers });
  } catch {
    // Do not expose provider payloads, authority, error text or account details.
    return NextResponse.json(
      { ok: false, code: 'PAYMENT_STATUS_UNAVAILABLE' },
      { status: 503, headers },
    );
  }
}
