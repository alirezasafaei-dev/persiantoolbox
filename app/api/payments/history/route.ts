import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/server/auth';
import { productionPaymentResume } from '@/lib/payments/subscription-payment-session';
import { query } from '@/lib/server/db';

type PaymentRow = {
  id: string;
  amount: string;
  method: string;
  status: string;
  created_at: string;
  gateway_authority: string | null;
  metadata: Record<string, unknown> | null;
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
      `SELECT id, amount, method,
              CASE WHEN status = 'failed' AND method = 'zarinpal' AND failure_code = 'GATEWAY_FAILED'
                THEN 'pending' ELSE status END AS status,
              created_at, gateway_authority, metadata
       FROM payments
       WHERE user_id = $1
       ORDER BY (payments.status IN ('pending', 'reconciliation_required') OR failure_code = 'GATEWAY_FAILED') DESC, created_at DESC
       LIMIT 10`,
      [user.id],
    );

    const now = Date.now();
    const payments = result.rows.map((row) => ({
      id: row.id,
      amount: Number(row.amount),
      method: row.method,
      status: row.status,
      createdAt: Number(row.created_at),
      ...(row.status === 'pending' && row.method === 'zarinpal'
        ? productionPaymentResume(row.gateway_authority, row.metadata ?? undefined, now)
        : undefined),
    }));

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
