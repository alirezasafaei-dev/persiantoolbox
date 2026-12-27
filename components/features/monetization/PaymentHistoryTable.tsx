'use client';

import { useEffect, useRef, useState } from 'react';
import type { PaymentEntry } from './account-utils';
import { formatDate } from './account-utils';
import {
  canDownloadPaymentReceipt,
  paymentCurrency,
  paymentPlanTitle,
} from '@/lib/payments/receipt-pdf';

interface PaymentHistoryTableProps {
  paymentHistory: PaymentEntry[];
  paymentHistoryLoading: boolean;
  paymentHistoryError: boolean;
  paymentPage: number;
  paymentHasMore: boolean;
  onPageChange: (page: number) => Promise<void>;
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

export default function PaymentHistoryTable(props: PaymentHistoryTableProps) {
  const section = useRef<HTMLElement>(null);

  // The account is resolved asynchronously, after the router handles the fragment.
  useEffect(() => {
    if (window.location.hash === '#payment-history' && section.current) {
      section.current.focus({ preventScroll: true });
      // Loading the ledger can interrupt a smooth scroll in WebKit.
      section.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, []);

  return (
    <section
      id="payment-history"
      ref={section}
      tabIndex={-1}
      aria-labelledby="payment-history-title"
      className="scroll-mt-24 rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
    >
      <h3 id="payment-history-title" className="text-lg font-bold text-(--text-primary) mb-3">
        تاریخچه پرداخت‌ها
      </h3>
      <PaymentHistoryContent {...props} />
    </section>
  );
}

function PaymentHistoryContent({
  paymentHistory,
  paymentHistoryLoading,
  paymentHistoryError,
  paymentPage,
  paymentHasMore,
  onPageChange,
  onPaymentRefresh,
}: PaymentHistoryTableProps) {
  const [now, setNow] = useState(Date.now);
  const [checking, setChecking] = useState<string>();
  const [notice, setNotice] = useState('');
  const [downloading, setDownloading] = useState<string>();
  const [downloadError, setDownloadError] = useState('');
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function downloadReceipt(payment: PaymentEntry) {
    if (!canDownloadPaymentReceipt(payment)) {
      return;
    }
    setDownloading(payment.id);
    setDownloadError('');
    try {
      const { createPaymentReceiptPdf } = await import('@/lib/payments/receipt-pdf');
      const bytes = await createPaymentReceiptPdf(payment);
      if (!active.current) {
        return;
      }
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      );
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = `persiantoolbox-receipt-${payment.id}.pdf`;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      if (active.current) {
        setDownloadError('دانلود رسید انجام نشد. دوباره تلاش کنید.');
      }
    } finally {
      if (active.current) {
        setDownloading(undefined);
      }
    }
  }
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
      <div role="status" className="text-sm text-(--text-muted) py-4 text-center">
        در حال بارگذاری...
      </div>
    );
  }

  if (paymentHistoryError) {
    return (
      <>
        <p role="alert" className="text-danger">
          تاریخچه پرداخت در دسترس نیست. این وضعیت به معنی نبود پرداخت نیست.
        </p>
        <button
          type="button"
          className="mt-3 text-primary underline"
          onClick={() => void onPageChange(paymentPage)}
        >
          تلاش دوباره برای دریافت پرداخت‌ها
        </button>
      </>
    );
  }

  return (
    <>
      {notice ? (
        <p role="status" className="mb-3 text-sm text-(--text-primary)">
          {notice}
        </p>
      ) : null}
      {downloadError ? (
        <p role="alert" className="mb-3 text-sm text-danger">
          {downloadError}
        </p>
      ) : null}
      {paymentHistory.length === 0 ? (
        <p className="text-sm text-(--text-muted) py-4 text-center">
          {paymentPage === 1 ? 'هنوز پرداختی ثبت نشده است.' : 'پرداختی در این صفحه وجود ندارد.'}
        </p>
      ) : null}
      <ul className="space-y-3">
        {paymentHistory.map((payment) => {
          const currency = paymentCurrency(payment.currency);
          const validAmount = Number.isSafeInteger(payment.amount) && payment.amount >= 0;
          return (
            <li key={payment.id} className="rounded-lg border border-(--border-light) p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{formatDate(payment.createdAt)}</span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${getStatusColor(payment.status)}`}
                >
                  {getStatusLabel(payment.status)}
                </span>
              </div>
              <div className="mt-2 font-semibold">
                {currency && validAmount ? (
                  <>
                    {payment.amount.toLocaleString('fa-IR')} {currency}
                  </>
                ) : (
                  'واحد مبلغ نیازمند بررسی است.'
                )}
              </div>
              <p className="mt-1">{paymentPlanTitle(payment)}</p>
              {payment.billingPeriod === 'yearly' && payment.periodDays === 365 && (
                <p>اشتراک سالانه (۳۶۵ روز)</p>
              )}
              <p className="mt-1 text-xs break-all text-(--text-muted)">
                شناسهٔ پیگیری <bdi>{payment.id}</bdi>
              </p>
              {payment.status === 'completed' && (
                <div className="mt-2 space-y-2">
                  <p>
                    {payment.delivered === true
                      ? 'تحویل ثبت شده است.'
                      : 'تحویل خرید هنوز تأیید نشده است.'}
                  </p>
                  {payment.delivered !== true && (
                    <a className="text-primary underline" href="/support">
                      پیگیری از پشتیبانی
                    </a>
                  )}
                  {canDownloadPaymentReceipt(payment) && (
                    <button
                      type="button"
                      className="block text-primary underline disabled:opacity-50"
                      disabled={downloading !== undefined}
                      onClick={() => void downloadReceipt(payment)}
                    >
                      {downloading === payment.id ? 'در حال ساخت رسید…' : 'دانلود رسید PDF'}
                    </button>
                  )}
                </div>
              )}
              {payment.status === 'pending' && payment.method === 'zarinpal' && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {payment.resumeUrl && payment.expiresAt && payment.expiresAt > now ? (
                    <a className="text-primary underline" href={payment.resumeUrl}>
                      ادامهٔ پرداخت (
                      {Math.ceil((payment.expiresAt - now) / 60_000).toLocaleString('fa-IR')} دقیقه)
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
            </li>
          );
        })}
      </ul>
      <nav aria-label="صفحه‌بندی پرداخت‌ها" className="mt-4 flex flex-wrap gap-3 items-center">
        {paymentPage > 1 && (
          <button
            type="button"
            className="text-primary underline"
            onClick={() => void onPageChange(paymentPage - 1)}
          >
            پرداخت‌های جدیدتر
          </button>
        )}
        {paymentHasMore ? (
          <button
            type="button"
            className="text-primary underline"
            onClick={() => void onPageChange(paymentPage + 1)}
          >
            پرداخت‌های قدیمی‌تر
          </button>
        ) : null}
      </nav>
    </>
  );
}
