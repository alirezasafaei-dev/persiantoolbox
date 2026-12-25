'use client';

import { useEffect, useState } from 'react';
import type { PaymentEntry } from './account-utils';
import { formatDate } from './account-utils';

interface PaymentHistoryTableProps {
  paymentHistory: PaymentEntry[];
  paymentHistoryLoading: boolean;
  onPaymentRefresh?: () => Promise<void>;
}

function getStatusColor(status: string): string {
  if (status === 'completed' || status === 'paid') {
    return 'bg-success/10 text-success';
  }
  if (status === 'failed' || status === 'cancelled') {
    return 'bg-danger/10 text-danger';
  }
  return 'bg-[var(--color-warning, #f59e0b)]/10 text-[var(--color-warning, #f59e0b)]';
}

function getStatusLabel(status: string): string {
  if (status === 'completed' || status === 'paid') {
    return 'موفق';
  }
  if (status === 'failed') {
    return 'ناموفق';
  }
  if (status === 'cancelled') {
    return 'لغو شده';
  }
  if (status === 'reconciliation_required') {
    return 'نیازمند پیگیری';
  }
  return 'در انتظار';
}

export default function PaymentHistoryTable({
  paymentHistory,
  paymentHistoryLoading,
  onPaymentRefresh,
}: PaymentHistoryTableProps) {
  const [now, setNow] = useState(Date.now);
  const [checking, setChecking] = useState<string>();
  const [notice, setNotice] = useState('');
  const hasResumablePayment = paymentHistory.some((payment) => payment.resumeUrl);
  useEffect(() => {
    if (!hasResumablePayment) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasResumablePayment]);

  async function checkPayment(id: string) {
    setChecking(id);
    setNotice('');
    try {
      const response = await fetch('/api/subscription/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: id, refresh: true }),
      });
      if (!response.ok) {
        throw new Error('Payment status unavailable');
      }
      const { outcome } = (await response.json()) as { outcome: string };
      setNotice(
        outcome === 'expired'
          ? 'مهلت نشست قبلی تمام شده و عدم پرداخت تأیید شد. می‌توانید دوباره خرید کنید.'
          : outcome === 'confirmed'
            ? 'پرداخت تأیید شد و وضعیت اشتراک به‌روز شد.'
            : outcome === 'legacy_observed'
              ? 'نشست قدیمی بررسی شد. ۳۰ دقیقهٔ دیگر وضعیت همین پرداخت را دوباره بررسی کنید.'
              : outcome === 'review'
                ? 'وضعیت پرداخت هنوز روشن نیست. شناسهٔ پرداخت را برای پشتیبانی بفرستید.'
                : 'پرداخت هنوز در انتظار بررسی است. کمی بعد دوباره وضعیت را بررسی کنید.',
      );
      await onPaymentRefresh?.();
    } catch {
      setNotice('بررسی پرداخت انجام نشد. کمی بعد دوباره تلاش کنید.');
    } finally {
      setChecking(undefined);
    }
  }
  if (paymentHistoryLoading) {
    return (
      <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
        <h3 className="text-lg font-bold text-(--text-primary) mb-3">تاریخچه پرداخت‌ها</h3>
        <div className="text-sm text-(--text-muted) py-4 text-center">در حال بارگذاری...</div>
      </section>
    );
  }

  if (paymentHistory.length === 0) {
    return (
      <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
        <h3 className="text-lg font-bold text-(--text-primary) mb-3">تاریخچه پرداخت‌ها</h3>
        <div className="text-sm text-(--text-muted) py-4 text-center">
          هنوز پرداختی ثبت نشده است.
        </div>
      </section>
    );
  }

  return (
    <section
      id="payment-history"
      className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
    >
      <h3 className="text-lg font-bold text-(--text-primary) mb-3">تاریخچه پرداخت‌ها</h3>
      {notice ? (
        <p role="status" className="mb-3 text-sm text-(--text-primary)">
          {notice}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-(--border-light)">
              <th className="text-right py-2 px-3 text-xs font-semibold text-(--text-muted)">
                تاریخ
              </th>
              <th className="text-right py-2 px-3 text-xs font-semibold text-(--text-muted)">
                مبلغ
              </th>
              <th className="text-right py-2 px-3 text-xs font-semibold text-(--text-muted)">
                روش
              </th>
              <th className="text-right py-2 px-3 text-xs font-semibold text-(--text-muted)">
                وضعیت
              </th>
            </tr>
          </thead>
          <tbody>
            {paymentHistory.map((payment) => (
              <tr key={payment.id} className="border-b border-(--border-light) last:border-0">
                <td className="py-2 px-3 text-(--text-primary)">{formatDate(payment.createdAt)}</td>
                <td className="py-2 px-3 text-(--text-primary) font-semibold">
                  {payment.amount.toLocaleString('fa-IR')} تومان
                  {payment.billingPeriod === 'yearly' && payment.periodDays === 365 ? (
                    <div className="text-xs font-normal text-(--text-secondary)">
                      اشتراک سالانه (۳۶۵ روز)
                    </div>
                  ) : null}
                </td>
                <td className="py-2 px-3 text-(--text-secondary)">{payment.method}</td>
                <td className="py-2 px-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${getStatusColor(payment.status)}`}
                  >
                    {getStatusLabel(payment.status)}
                  </span>
                  {payment.status === 'pending' && payment.method === 'zarinpal' && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {payment.resumeUrl && payment.expiresAt && payment.expiresAt > now ? (
                        <a className="text-primary underline" href={payment.resumeUrl}>
                          ادامهٔ پرداخت (
                          {Math.ceil((payment.expiresAt - now) / 60_000).toLocaleString('fa-IR')}{' '}
                          دقیقه)
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="text-primary underline disabled:opacity-50"
                        disabled={checking !== undefined}
                        onClick={() => void checkPayment(payment.id)}
                      >
                        {checking === payment.id ? 'در حال بررسی…' : 'بررسی دوبارهٔ وضعیت'}
                      </button>
                    </div>
                  )}
                  {(payment.status === 'pending' ||
                    payment.status === 'reconciliation_required') && (
                    <div className="mt-2 text-xs text-(--text-muted)">
                      شناسهٔ پیگیری <bdi>{payment.id}</bdi>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
