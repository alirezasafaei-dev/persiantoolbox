'use client';

import { useState } from 'react';
import SavedFinanceCalculations from '@/components/features/finance/SavedFinanceCalculations';
import { Button, Card } from '@/components/ui';

type LegacySummary = { tool: string; outputSummary: string; timestamp: number };
const STORAGE_KEY = 'persian-tools.history.v1';

function readLegacySummaries() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const stored: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(stored)) {
    throw new Error('Invalid local history');
  }
  const records: LegacySummary[] = [];
  for (const item of stored) {
    if (
      typeof item?.tool === 'string' &&
      typeof item.outputSummary === 'string' &&
      typeof item.timestamp === 'number' &&
      Number.isFinite(new Date(item.timestamp).getTime())
    ) {
      records.push({
        tool: item.tool,
        outputSummary: item.outputSummary,
        timestamp: item.timestamp,
      });
    }
  }
  return { records, partial: records.length !== stored.length };
}

export default function HistoryContent() {
  const [finance, setFinance] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof readLegacySummaries> | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    setConfirm(false);
    try {
      setHistory(history ? null : readLegacySummaries());
    } catch {
      setError('خواندن تاریخچه قدیمی ممکن نشد. دسترسی مرورگر به حافظه یا قالب داده را بررسی کنید.');
    }
  }

  function clearHistory() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      setHistory({ records: [], partial: false });
      setError(null);
    } catch {
      setError('تاریخچه پاک نشد. دسترسی به حافظه مرورگر را بررسی و دوباره تلاش کنید.');
    }
    setConfirm(false);
  }

  return (
    <div className="space-y-5 py-8">
      <h1 className="text-2xl font-bold text-(--text-primary)">ذخیره‌ها و تاریخچه این مرورگر</h1>
      <section id="finance" className="section-surface scroll-mt-24 rounded-lg p-5 space-y-4">
        <h2 className="text-lg font-bold">ذخیره‌های مالی</h2>
        <p>
          با نمایش فهرست، خلاصه محاسباتی که با این حساب یا در حالت مهمان ذخیره کرده‌اید در همین
          مرورگر باز می‌شود.
        </p>
        <Button aria-expanded={finance} onClick={() => setFinance((value) => !value)}>
          {finance ? 'پنهان کردن ذخیره‌های مالی' : 'نمایش ذخیره‌های مالی این مرورگر'}
        </Button>
        {finance ? <SavedFinanceCalculations /> : null}
      </section>
      <section className="section-surface space-y-4 rounded-lg border border-(--border-light) p-5 md:p-8">
        <h2 className="text-lg font-bold text-(--text-primary)">تاریخچه قدیمی این مرورگر</h2>
        <p className="text-(--text-secondary)">
          ثبت خودکار تاریخچه عملیات غیرفعال است. اینجا فقط خلاصه‌های قدیمی همین مرورگر را می‌بینید.
          این اطلاعات به حساب خاصی تعلق ندارد و ممکن است مربوط به افراد دیگری باشد که از این دستگاه
          استفاده کرده‌اند.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button aria-expanded={!!history} onClick={toggle}>
            {history ? 'پنهان کردن تاریخچه' : 'نمایش تاریخچه قدیمی این مرورگر'}
          </Button>
          {((history?.records.length ?? 0) > 0 || history?.partial === true || error !== null) &&
          !confirm ? (
            <Button onClick={() => setConfirm(true)} variant="danger">
              پاک کردن تاریخچه قدیمی
            </Button>
          ) : null}
        </div>
        {error ? <p role="alert">{error}</p> : null}
        {history?.partial ? <p role="alert">بخشی از تاریخچه قابل خواندن نیست.</p> : null}
        {confirm ? (
          <div className="space-y-3">
            <p>همهٔ خلاصه‌های قدیمی این مرورگر، حتی موارد ناخوانا، برای همیشه حذف می‌شوند.</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setConfirm(false)} variant="secondary">
                انصراف
              </Button>
              <Button onClick={clearHistory} variant="danger">
                تأیید پاک کردن تاریخچه
              </Button>
            </div>
          </div>
        ) : null}
      </section>
      {history && !history.partial && !history.records.length ? (
        <p role="status">تاریخچه‌ای موجود نیست.</p>
      ) : null}
      {history?.records.map((entry, i) => (
        <Card key={i} className="p-4 [overflow-wrap:anywhere]">
          <span className="text-sm font-semibold text-(--text-primary)">{entry.tool}</span>
          <time
            className="text-xs text-(--text-muted) ms-3"
            dateTime={new Date(entry.timestamp).toISOString()}
          >
            {new Intl.DateTimeFormat('fa-IR').format(entry.timestamp)}
          </time>
          <p className="text-sm text-(--text-secondary) mt-2">{entry.outputSummary}</p>
        </Card>
      ))}
    </div>
  );
}
