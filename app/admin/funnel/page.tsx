'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '@/shared/ui/Card';

type Counters = {
  lastUpdated: string | null;
  pageViews: number | null;
  toolStarts: number | null;
  toolCompletions: number | null;
  checkoutStarts: number | null;
  checkoutCompleteEvents: number | null;
};

const METRICS = [
  ['pageViews', 'بازدید ثبت‌شدهٔ صفحات'],
  ['toolStarts', 'شروع ابزار'],
  ['toolCompletions', 'تکمیل ابزار'],
  ['checkoutStarts', 'شروع پرداخت'],
  ['checkoutCompleteEvents', 'رویداد تکمیل پرداخت'],
] as const;

export default function FunnelDashboardPage() {
  const [data, setData] = useState<Counters | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/admin/funnel', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) {
          setData(payload?.ok === true ? payload.data : null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-6">
      <section className="section-surface space-y-3 p-6 md:p-8">
        <h1 className="text-3xl font-black text-(--text-primary)">رویدادهای مسیر استفاده و خرید</h1>
        <p className="text-(--text-secondary)">
          منبع: شمارنده‌های رویداد سامانه، همهٔ زمان‌ها. رویدادها جداگانه شمرده می‌شوند و به نشست یا
          کاربر یکتا متصل نیستند.
        </p>
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            className="text-primary underline"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setAttempt((previous) => previous + 1);
            }}
          >
            دریافت دوباره
          </button>
          <Link className="text-primary underline" href="/admin/monetization">
            گزارش پرداخت ثبت‌شده و تحویل اشتراک
          </Link>
        </div>
      </section>
      {loading ? <p role="status">در حال دریافت رویدادها…</p> : null}
      {!loading && !data ? <p role="alert">گزارش رویدادها در دسترس نیست.</p> : null}
      {!loading && data ? (
        <Card className="space-y-4 p-6">
          <p className="text-sm text-(--text-muted)">
            آخرین به‌روزرسانی شمارنده‌ها:{' '}
            {data.lastUpdated
              ? new Date(data.lastUpdated).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' })
              : 'ناموجود'}
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {METRICS.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd className="font-bold">{data[key]?.toLocaleString('fa-IR') ?? 'ناموجود'}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}
    </div>
  );
}
