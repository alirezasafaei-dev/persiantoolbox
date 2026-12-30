'use client';

import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import UserBadges from '@/components/ui/UserBadges';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import { clearUsage, getUsageSnapshot } from '@/shared/analytics/localUsage';
import RecentActivities from './RecentActivities';
import TopToolsSection from './TopToolsSection';

export default function StatsCards() {
  const [snapshot, setSnapshot] = useState<ReturnType<typeof getUsageSnapshot> | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const tools = Object.entries(snapshot?.paths ?? {}).map(([path, count]) => ({
    path,
    count,
    name: getToolByPathOrThrow(path).title,
    timestamp: snapshot?.viewedAt[path] ?? 0,
  }));
  function toggle() {
    setFailed(false);
    setConfirm(false);
    setSnapshot(snapshot ? null : getUsageSnapshot());
  }
  function clear() {
    const cleared = clearUsage();
    setFailed(!cleared);
    setConfirm(false);
    setSnapshot(getUsageSnapshot());
  }

  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-lg font-bold text-(--text-primary)">بازدید از ابزارها در این مرورگر</h2>
      <p className="text-sm text-(--text-secondary)">
        این آمار بین کاربران همین مرورگر مشترک است و به حساب شما وصل نیست. برای هر ابزار در هر ۲۴
        ساعت حداکثر یک بازدید ثبت می‌شود. بازدید به معنی انجام کار یا ساخت فایل نیست.
      </p>
      <Button variant="secondary" onClick={toggle} aria-expanded={!!snapshot}>
        {snapshot ? 'پنهان کردن بازدیدها' : 'نمایش بازدیدهای این مرورگر'}
      </Button>
      {snapshot ? (
        <section aria-label="بازدیدهای این مرورگر" className="space-y-4">
          {snapshot.unavailable ? (
            <p role="alert">
              خواندن بازدیدها ممکن نشد. دسترسی به حافظه مرورگر و قالب داده را بررسی کنید.
            </p>
          ) : (
            <>
              <p role="status">
                {snapshot.totalViews.toLocaleString('fa-IR')} بازدید از{' '}
                {tools.length.toLocaleString('fa-IR')} ابزار
              </p>
              <RecentActivities
                recentActivities={tools
                  .filter((item) => item.timestamp > 0)
                  .sort((a, b) => b.timestamp - a.timestamp)
                  .slice(0, 5)}
              />
              <TopToolsSection
                topTools={[...tools].sort((a, b) => b.count - a.count).slice(0, 5)}
              />
              <UserBadges total={snapshot.totalViews} />
            </>
          )}
          {failed ? (
            <p role="alert">
              پاک کردن بازدیدها کامل نشد. دسترسی به حافظه مرورگر را بررسی کنید و دوباره تلاش کنید.
            </p>
          ) : null}
          {confirm ? (
            <>
              <p>همهٔ بازدیدهای ثبت‌شده برای کاربران این مرورگر حذف می‌شوند.</p>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setConfirm(false)}>
                  انصراف
                </Button>
                <Button variant="danger" onClick={clear}>
                  تأیید پاک کردن بازدیدها
                </Button>
              </div>
            </>
          ) : (
            <Button variant="tertiary" onClick={() => setConfirm(true)}>
              پاک کردن بازدیدهای این مرورگر
            </Button>
          )}
        </section>
      ) : null}
    </Card>
  );
}
