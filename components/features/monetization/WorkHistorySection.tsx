'use client';

import { useEffect, useState } from 'react';
import { Card, AsyncState } from '@/components/ui';
import ActivityTimelineSection from './ActivityTimelineSection';
import {
  buildActivityTimeline,
  formatDate,
  type SubscriptionInfo,
  type HistoryEntry,
} from './account-utils';

export default function WorkHistorySection({
  subscription,
}: {
  subscription: SubscriptionInfo | null;
}) {
  const [historyStatus, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error' | 'disabled'>(
    'loading',
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [retry, setRetry] = useState(0);
  const historyRecoveryNotice = retry ? 'ارتباط مجدد برقرار شد و تاریخچه بازیابی شد.' : null;

  useEffect(() => {
    if (!subscription) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    let active = true;
    async function read() {
      setStatus('loading');
      setHistory([]);
      try {
        const response = await fetch('/api/history', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!active) {
          return;
        }
        if (response.status === 410) {
          setStatus('disabled');
          return;
        }
        if (!response.ok) {
          throw new Error('History unavailable');
        }
        const { entries } = (await response.json()) as { entries?: HistoryEntry[] };
        if (!active) {
          return;
        }
        if (
          !Array.isArray(entries) ||
          !entries.every(
            (entry) =>
              entry &&
              typeof entry.tool === 'string' &&
              typeof entry.inputSummary === 'string' &&
              typeof entry.outputSummary === 'string' &&
              Number.isFinite(entry.createdAt) &&
              Number.isFinite(new Date(entry.createdAt).getTime()),
          )
        ) {
          throw new Error('Invalid history');
        }
        setHistory(entries);
        setStatus(entries.length ? 'ready' : 'empty');
      } catch {
        if (active) {
          setStatus('error');
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
    void read();
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [subscription, retry]);

  return (
    <section className="space-y-4">
      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-(--text-primary)">تاریخچه کارها</h2>
        {subscription && historyStatus !== 'disabled' ? (
          <div className="space-y-3">
            {historyStatus === 'loading' && (
              <AsyncState
                variant="loading"
                title="در حال دریافت تاریخچه"
                description="چند لحظه صبر کنید."
              />
            )}
            {historyStatus === 'error' && (
              <AsyncState
                variant="error"
                description="دریافت تاریخچه با خطا مواجه شد."
                action={{
                  label: 'تلاش مجدد',
                  onClick: () => {
                    setRetry((value) => value + 1);
                  },
                }}
              />
            )}
            {historyStatus === 'empty' && (
              <div className="space-y-2">
                <AsyncState
                  variant="empty"
                  title="تاریخچه خالی است"
                  description="هنوز موردی ثبت نشده است."
                />
                {historyRecoveryNotice ? (
                  <p role="status" className="text-sm font-semibold text-success">
                    {historyRecoveryNotice}
                  </p>
                ) : null}
              </div>
            )}
            {historyStatus === 'ready' && (
              <div className="space-y-2">
                {historyRecoveryNotice ? (
                  <p role="status" className="text-sm font-semibold text-success">
                    {historyRecoveryNotice}
                  </p>
                ) : null}
                {history.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm"
                  >
                    <div className="font-semibold text-(--text-primary)">{entry.tool}</div>
                    <div className="text-xs text-(--text-muted)">
                      {entry.inputSummary} → {entry.outputSummary}
                    </div>
                    <div className="text-xs text-(--text-muted)">{formatDate(entry.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="text-sm text-(--text-muted)">
            ثبت خودکار تاریخچه کارها در حساب غیرفعال است. خرید اشتراک این قابلیت را فعال نمی‌کند.
          </div>
        )}
      </Card>
      {subscription && historyStatus === 'ready' ? (
        <ActivityTimelineSection
          activityTimeline={buildActivityTimeline(history, {
            lastUpdated: 0,
            totalViews: 0,
            paths: {},
          })}
        />
      ) : null}
    </section>
  );
}
