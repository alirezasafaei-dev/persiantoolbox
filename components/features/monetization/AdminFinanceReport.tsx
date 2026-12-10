'use client';

import { useEffect, useState } from 'react';
import type { readAdminFinanceReport } from '@/lib/server/admin-finance-report';
import { Card } from '@/components/ui';

type Report = Awaited<ReturnType<typeof readAdminFinanceReport>>;
type ReportState =
  | { status: 'loading' | 'unavailable' | 'forbidden' }
  | { status: 'ready'; data: Report };

const numberFormat = new Intl.NumberFormat('fa-IR');
const dateFormat = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'medium',
});
const timestampFormat = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatAmount(value: string | null | undefined, currency = ''): string {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,39})$/.test(value)) {
    return 'ناموجود';
  }
  return `${numberFormat.format(BigInt(value))}${currency}`;
}

export default function AdminFinanceReport() {
  const [report, setReport] = useState<ReportState>({ status: 'loading' });
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/admin/finance', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          return;
        }
        if (response.status === 401 || response.status === 403) {
          setReport({ status: 'forbidden' });
          return;
        }
        if (!response.ok) {
          setReport({ status: 'unavailable' });
          return;
        }
        const payload = (await response.json()) as { ok?: boolean; data?: Report };
        if (controller.signal.aborted) {
          return;
        }
        if (
          !payload.ok ||
          !payload.data?.result ||
          !Number.isFinite(payload.data.window?.startMs) ||
          !Number.isFinite(payload.data.window?.endMs) ||
          !Number.isFinite(Date.parse(payload.data.asOf)) ||
          payload.data.currency !== 'IRR'
        ) {
          setReport({ status: 'unavailable' });
          return;
        }
        setReport({ status: 'ready', data: payload.data });
      } catch {
        if (!controller.signal.aborted) {
          setReport({ status: 'unavailable' });
        }
      }
    })();
    return () => controller.abort();
  }, [requestNumber]);

  return (
    <Card className="space-y-4 p-6">
      <h2 className="text-lg font-bold text-(--text-primary)">گزارش پرداخت و تحویل اشتراک</h2>
      {report.status === 'loading' && <p role="status">در حال بارگذاری گزارش مالی…</p>}
      {report.status === 'forbidden' && <p role="alert">دسترسی به گزارش مالی مجاز نیست.</p>}
      {report.status === 'unavailable' && (
        <div className="space-y-2" role="alert">
          <p>گزارش مالی در دسترس نیست.</p>
          <button
            type="button"
            className="text-primary underline"
            onClick={() => {
              setReport({ status: 'loading' });
              setRequestNumber((previous) => previous + 1);
            }}
          >
            تلاش دوباره
          </button>
        </div>
      )}
      {report.status === 'ready' && (
        <>
          <p className="text-sm text-(--text-secondary)">
            منبع: ثبت پرداخت‌های زرین‌پال با شناسهٔ مرجع و تحویل ثبت‌شدهٔ اشتراک یا بستهٔ خروجی.
          </p>
          <p className="text-sm text-(--text-secondary)">
            بازهٔ تکمیل پرداخت: {dateFormat.format(report.data.window.startMs)} تا{' '}
            {dateFormat.format(report.data.window.endMs - 1)}، به وقت تهران. خوانده‌شده در{' '}
            {timestampFormat.format(Date.parse(report.data.asOf))}.
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt>پرداخت‌های تکمیل‌شده با شناسهٔ مرجع</dt>
              <dd className="font-bold">
                {formatAmount(report.data.result['recorded_completed_with_ref'])}
              </dd>
            </div>
            <div>
              <dt>تحویل اشتراک ثبت‌شده</dt>
              <dd className="font-bold">
                {formatAmount(report.data.result['recorded_subscription_fulfilled'])}
              </dd>
            </div>
            <div>
              <dt>تحویل بستهٔ خروجی ثبت‌شده</dt>
              <dd className="font-bold">
                {formatAmount(report.data.result['recorded_export_pack_fulfilled'])}
              </dd>
            </div>
            <div>
              <dt>جمع ناخالص پرداخت‌های واجد شرایط</dt>
              <dd className="font-bold">
                {formatAmount(report.data.result.completed_with_ref_gross_irr, ' ریال')}
              </dd>
            </div>
            {report.data.result.completed_with_ref_gross_irr === null && (
              <div>
                <dt>جمع مبالغ ثبت‌شده</dt>
                <dd className="font-bold">
                  {formatAmount(report.data.result['known_completed_subtotal_irr'], ' ریال')}
                </dd>
              </div>
            )}
            <div>
              <dt>پرداخت‌های تکمیل‌شدهٔ فاقد مبلغ ریالی</dt>
              <dd>{formatAmount(report.data.result['completed_missing_irr'])}</dd>
            </div>
            <div>
              <dt>پرداخت‌های نیازمند تطبیق در بازه</dt>
              <dd>{formatAmount(report.data.result['in_window_reconciliation'])}</dd>
            </div>
            <div>
              <dt>تسویهٔ درگاه</dt>
              <dd>تأیید نشده</dd>
            </div>
          </dl>
        </>
      )}
    </Card>
  );
}
