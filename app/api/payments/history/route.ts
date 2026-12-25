import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/server/auth';
import { assertAnnualIntent, hasAnnualIntent } from '@/lib/payments/annual-intent';
import { productionPaymentResume } from '@/lib/payments/subscription-payment-session';
import { query } from '@/lib/server/db';

type PaymentRow = {
  id: string;
  amount: string;
  method: string;
  status: string;
  created_at: string;
  gateway_authority: string | null;
  gateway_amount_irr: string | null;
  currency: string;
  metadata: Record<string, unknown> | null;
  fulfillment_metadata: Record<string, unknown> | null;
};

export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user?.id) {
      return NextResponse.json(
        { ok: false, error: 'برای مشاهده تاریخچه پرداخت باید وارد شوید.' },
        { status: 401 },
      );
    }

    const result = await query<PaymentRow>(
      `SELECT p.id, p.amount, p.method,
              CASE WHEN status = 'failed' AND method = 'zarinpal' AND failure_code = 'GATEWAY_FAILED'
                THEN 'pending' ELSE status END AS status,
              p.created_at, p.currency, p.gateway_authority, p.gateway_amount_irr, p.metadata, f.metadata AS fulfillment_metadata
       FROM payments p
       LEFT JOIN payment_fulfillments f ON f.payment_id = p.id
       WHERE p.user_id = $1
       ORDER BY (p.status IN ('pending', 'reconciliation_required') OR failure_code = 'GATEWAY_FAILED') DESC, created_at DESC
       LIMIT 10`,
      [user.id],
    );

    const now = Date.now();
    const payments = result.rows.map((row) => {
      const intent = hasAnnualIntent(row.metadata ?? undefined);
      let signedAnnual = false;
      if (intent && row.metadata) {
        try {
          assertAnnualIntent(
            {
              id: row.id,
              userId: user.id,
              amountToman: Number(row.amount),
              gatewayAmountRial: Number(row.gateway_amount_irr),
              authority: row.gateway_authority ?? '',
              currency: row.currency,
              method: row.method,
            },
            row.metadata,
          );
          signedAnnual = true;
        } catch {
          // Never offer an invalid annual order for resume.
        }
      }
      const annual =
        row.status === 'completed'
          ? row.fulfillment_metadata?.['billingPeriod'] === 'yearly' &&
            row.fulfillment_metadata?.['periodDays'] === 365
          : signedAnnual;
      return {
        id: row.id,
        amount: Number(row.amount),
        method: row.method,
        status: row.status,
        createdAt: Number(row.created_at),
        ...(annual ? { billingPeriod: 'yearly', periodDays: 365 } : {}),
        ...(row.status === 'pending' && row.method === 'zarinpal' && (!intent || signedAnnual)
          ? productionPaymentResume(row.gateway_authority, row.metadata ?? undefined, now)
          : undefined),
      };
    });

    return NextResponse.json(
      { ok: true, payments },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'خطا در دریافت تاریخچه پرداخت.',
      },
      { status: 500 },
    );
  }
}
