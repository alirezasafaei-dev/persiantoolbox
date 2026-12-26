'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import StatCard from '@/shared/ui/StatCard';
import Card from '@/shared/ui/Card';
import Button from '@/shared/ui/Button';
import BarChart from '@/shared/ui/charts/BarChart';
import type { BarChartData } from '@/shared/ui/charts/BarChart';
import LoadingSpinner from '@/shared/ui/LoadingSpinner';
import type { OpsDashboardSnapshot } from '@/lib/admin/opsDashboard';
import { getCategories, getToolCountForDisplay } from '@/lib/tools-registry';
import { toPersianNumbers } from '@/shared/utils/localization/persian';

type AuditEntry = {
  id: string;
  timestamp: string;
  action: string;
  user_name: string;
  details: string;
};

type AnalyticsSummary = {
  totalPageViews: number | null;
  topPaths: Array<{ path: string; views: number }>;
  dailyViews: Array<{ date: string; views: number }>;
};

const ACTION_LABELS: Record<string, string> = {
  login: 'ورود',
  logout: 'خروج',
  settings_change: 'تغییر تنظیمات',
  tool_toggle: 'تغییر وضعیت ابزار',
  user_update: 'بروزرسانی کاربر',
  content_update: 'بروزرسانی محتوا',
  system_action: 'عملیات سیستم',
  other: 'سایر',
};

export default function AdminDashboardPage() {
  const [ops, setOps] = useState<OpsDashboardSnapshot | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [emailTestState, setEmailTestState] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [opsRes, analyticsRes, auditRes] = await Promise.all([
        fetch('/api/admin/ops', { cache: 'no-store' })
          .then(async (r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch('/api/admin/analytics?range=7d')
          .then((r) => r.json())
          .catch(() => null),
        fetch('/api/admin/audit?limit=10')
          .then((r) => r.json())
          .catch(() => null),
      ]);

      setOps(opsRes?.ok === true ? (opsRes.snapshot ?? null) : null);
      setAnalytics(analyticsRes?.ok === true ? analyticsRes : null);
      if (auditRes?.ok) {
        setAuditEntries(auditRes.entries ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleQuickAction = async (action: string) => {
    if (action === 'clearCache') {
      // eslint-disable-next-line no-alert
      if (!window.confirm('آیا از پاکسازی کش اطمینان دارید؟')) {
        return;
      }
    }
    setActionLoading(action);
    try {
      const endpoints: Record<string, { url: string; method: string; body?: string }> = {
        clearCache: {
          url: '/api/admin/ops/actions',
          method: 'POST',
          body: JSON.stringify({ action: 'clear-cache' }),
        },
        exportData: { url: '/api/admin/analytics?range=30d', method: 'GET' },
        sendTestEmail: {
          url: '/api/admin/ops/actions',
          method: 'POST',
          body: JSON.stringify({ action: 'test-email' }),
        },
      };
      const ep = endpoints[action];
      if (!ep) {
        return;
      }

      const fetchOptions: RequestInit = { method: ep.method };
      if (ep.body) {
        fetchOptions.body = ep.body;
        fetchOptions.headers = { 'Content-Type': 'application/json' };
      }
      const res = await fetch(ep.url, fetchOptions);
      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        setActionError(errorData?.reason ?? 'خطا در انجام عملیات');
        setTimeout(() => setActionError(null), 5000);
        return;
      }
      if (action === 'exportData') {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `analytics-export-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (action === 'sendTestEmail') {
        const result = await res.json();
        setEmailTestState(result.data?.message ?? 'درخواست ایمیل آزمایشی ثبت شد.');
        setActionError(null);
      } else {
        setActionError(null);
      }
    } catch {
      setActionError('خطا در انجام عملیات');
      setTimeout(() => setActionError(null), 5000);
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const checks = [
    {
      title: 'سرور اصلی',
      source: 'پاسخ سرویس مدیریت',
      ok: ops?.serviceHealth.health.ok,
      pass: 'فعال',
      fail: 'مشکل',
    },
    {
      title: 'دیتابیس',
      source: 'آزمون اتصال PostgreSQL',
      ok: ops?.dependencies.database.ok,
      pass: 'متصل',
      fail: 'آزمون ناموفق',
    },
    {
      title: 'آمادگی سرویس',
      source: 'همان ارزیابی مسیر /api/ready',
      ok: ops?.serviceHealth.ready.ok,
      pass: 'آماده',
      fail: 'آماده نیست',
    },
  ];
  const snapshotTime = ops?.generatedAt ? new Date(ops.generatedAt) : null;

  const firstChartDay = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const dailyChartData: BarChartData[] = (analytics?.dailyViews ?? [])
    .filter((d) => d.date >= firstChartDay)
    .map((d) => ({ label: d.date, value: d.views }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-(--text-primary)">داشبورد مدیریت</h1>
          <p className="mt-1 text-sm text-(--text-muted)">
            بروزرسانی خودکار هر ۳۰ ثانیه · زمان ثبت گزارش عملیات:{' '}
            {snapshotTime && Number.isFinite(snapshotTime.getTime())
              ? snapshotTime.toLocaleString('fa-IR')
              : 'ناموجود'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchData}>
          🔄 بروزرسانی دستی
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="بازدید ثبت‌شدهٔ صفحات"
          value={analytics?.totalPageViews?.toLocaleString('fa-IR') ?? 'ناموجود'}
          description="همهٔ زمان‌ها، شمارندهٔ سامانه"
        />
        <StatCard
          title="نسخهٔ برنامه"
          value={ops?.runtime.version ?? 'ناموجود'}
          description="گزارش عملیات"
        />
        <StatCard
          title="ابزارهای فعال"
          value={toPersianNumbers(getToolCountForDisplay())}
          description={`در ${toPersianNumbers(getCategories().length)} دسته‌بندی`}
        />
      </div>

      {/* System Health + Daily Chart Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* System Health */}
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-(--text-primary)">وضعیت سلامت سیستم</h2>
          <div className="space-y-3">
            {checks.map(({ title, source, ok, pass, fail }) => {
              const color =
                ok === undefined ? 'text-(--text-muted)' : ok ? 'text-success' : 'text-danger';
              return (
                <div
                  key={title}
                  className="flex items-center justify-between rounded-md bg-(--surface-2) px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-(--text-primary)">{title}</p>
                    <p className="text-xs text-(--text-muted)">{source}</p>
                  </div>
                  <span className={`text-xs font-semibold ${color}`}>
                    {ok === undefined ? 'ناموجود' : ok ? pass : fail}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Daily Active Users Chart */}
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-(--text-primary)">
            بازدید روزانهٔ ثبت‌شده در ۷ روز UTC
          </h2>
          {dailyChartData.length > 0 ? (
            <BarChart data={dailyChartData} height={180} color="var(--color-primary)" />
          ) : (
            <div className="flex h-[180px] items-center justify-center text-sm text-(--text-muted)">
              داده‌ای موجود نیست
            </div>
          )}
        </Card>
      </div>

      {/* Quick Actions */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-bold text-(--text-primary)">عملیات سریع</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => handleQuickAction('clearCache')}
            isLoading={actionLoading === 'clearCache'}
          >
            🗑️ پاکسازی کش
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => handleQuickAction('exportData')}
            isLoading={actionLoading === 'exportData'}
          >
            📦 خروجی داده‌ها
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => handleQuickAction('sendTestEmail')}
            isLoading={actionLoading === 'sendTestEmail'}
          >
            📧 ایمیل آزمایشی
          </Button>
        </div>
        {emailTestState ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <p role="status">{emailTestState}</p>
            <button
              type="button"
              className="text-primary underline py-2"
              onClick={async () => {
                try {
                  const response = await fetch('/api/admin/ops/actions?section=email', {
                    cache: 'no-store',
                  });
                  const result = await response.json();
                  if (!response.ok || !result.ok) {
                    throw new Error();
                  }
                  const messages: Record<string, string> = {
                    queued: 'در انتظار ارسال',
                    sent: 'ارسال به سرویس ایمیل تأیید شد.',
                    failed: 'ارسال ایمیل انجام نشد.',
                    none: 'درخواستی ثبت نشده است.',
                  };
                  setEmailTestState(
                    messages[result.data?.email?.state] ?? 'وضعیت ارسال نامعلوم است.',
                  );
                } catch {
                  setEmailTestState('دریافت وضعیت ارسال انجام نشد.');
                }
              }}
            >
              بررسی وضعیت ایمیل
            </button>
          </div>
        ) : null}
        {actionError ? (
          <p className="mt-3 text-sm font-semibold text-danger">{actionError}</p>
        ) : null}
      </Card>

      {/* Recent Activity Feed */}
      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-(--text-primary)">آخرین فعالیت‌ها</h2>
          <Link href="/admin/audit" className="text-xs font-semibold text-primary hover:underline">
            مشاهده همه →
          </Link>
        </div>
        {auditEntries.length > 0 ? (
          <div className="space-y-2">
            {auditEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-md bg-(--surface-2) px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {ACTION_LABELS[entry.action]?.charAt(0) ?? '?'}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-(--text-primary)">
                      {ACTION_LABELS[entry.action] ?? entry.action}
                    </p>
                    <p className="truncate text-xs text-(--text-muted)">
                      {entry.user_name || 'ناشناخته'} — {entry.details}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-(--text-muted)">
                  {new Date(entry.timestamp).toLocaleString('fa-IR', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-(--text-muted)">هنوز فعالیتی ثبت نشده است.</p>
        )}
      </Card>

      {/* Quick Links */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-bold text-(--text-primary)">دسترسی سریع</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: '/admin/analytics', label: 'آمار و تحلیل', icon: '📈' },
            { href: '/admin/content', label: 'مدیریت محتوا', icon: '📝' },
            { href: '/admin/tools', label: 'مدیریت ابزارها', icon: '🛠️' },
            { href: '/admin/users', label: 'مدیریت کاربران', icon: '👥' },
            { href: '/admin/site-settings', label: 'تنظیمات سایت', icon: '⚙️' },
            { href: '/admin/monetization', label: 'درآمدزایی', icon: '💰' },
            { href: '/admin/ops', label: 'عملیات سرور', icon: '🖥️' },
            { href: '/admin/audit', label: 'گزارش عملیات', icon: '📋' },
            { href: '/admin/funnel', label: 'قیف تبدیل', icon: '🔄' },
            { href: '/admin/google-search-console', label: 'Google Search Console', icon: '🔍' },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--surface-1) p-4 transition-colors hover:border-primary hover:bg-primary/5"
            >
              <span className="text-xl">{link.icon}</span>
              <span className="text-sm font-semibold text-(--text-primary)">{link.label}</span>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
