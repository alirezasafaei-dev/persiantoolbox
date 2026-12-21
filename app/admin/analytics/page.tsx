'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Card from '@/shared/ui/Card';
import DataTable from '@/shared/ui/DataTable';
import Tabs from '@/shared/ui/Tabs';
import BarChart from '@/shared/ui/charts/BarChart';
import PieChart from '@/shared/ui/charts/PieChart';
import LineChart from '@/shared/ui/charts/LineChart';

type AnalyticsData = {
  ok?: boolean;
  error?: string;
  message?: string;
  totalPageViews: number | null;
  range: DateRange;
  dailyViewsAvailable: boolean;
  toolFunnelAvailable: boolean;
  toolFunnel: Array<{
    toolId: string;
    starts: number | null;
    completions: number | null;
    outputCopies: number | null;
  }>;
  topPaths: Array<{ path: string; views: number }>;
  topEvents: Array<{ event: string; count: number }>;
  dailyViews: Array<{ date: string; views: number }>;
  categoryBreakdown: Array<{ category: string; views: number }>;
  lastUpdated: string | null;
};

type DateRange = 'all' | 'today' | '28d' | '7d' | '30d';

function sumRecordedCounts(counts: Array<number | null> = []): number | null {
  const recorded = counts.filter((count) => count !== null);
  return recorded.length ? recorded.reduce((total, count) => total + count, 0) : null;
}

function renderToolCount(value: unknown): string {
  return typeof value === 'number' ? value.toLocaleString('fa-IR') : 'ثبت نشده';
}

const DATE_RANGES: { value: DateRange; label: string }[] = [
  { value: 'all', label: 'همه زمان‌ها' },
  { value: '30d', label: '۳۰ روز اخیر' },
  { value: '7d', label: '۷ روز اخیر' },
  { value: '28d', label: '۲۸ روز اخیر' },
  { value: 'today', label: 'امروز به وقت UTC' },
];

function toCSV(data: AnalyticsData): string {
  const lines: string[] = [];
  lines.push('Metric,Value');
  lines.push(`Recorded page views (all time),${data.totalPageViews ?? 'Unavailable'}`);
  lines.push('');
  lines.push('--- Top Paths ---');
  lines.push('Path,Recorded Events');
  for (const p of data.topPaths) {
    lines.push(`${p.path},${p.views}`);
  }
  lines.push('');
  lines.push('--- Events ---');
  lines.push('Event,Count');
  for (const e of data.topEvents) {
    lines.push(`${e.event},${e.count}`);
  }
  lines.push('');
  lines.push('--- Category Breakdown ---');
  lines.push('Category,Recorded Events');
  for (const c of data.categoryBreakdown) {
    lines.push(`${c.category},${c.views}`);
  }
  lines.push('');
  lines.push('--- Daily Views ---');
  lines.push('Date,Views');
  for (const d of data.dailyViews) {
    lines.push(`${d.date},${d.views}`);
  }
  lines.push('', '--- Tool Counts ---', `Range,${data.range} UTC`);
  if (data.toolFunnelAvailable) {
    lines.push('Tool,Starts,Completions,Output Copies');
    for (const { toolId, starts, completions, outputCopies } of data.toolFunnel) {
      lines.push(`${toolId},${starts ?? ''},${completions ?? ''},${outputCopies ?? ''}`);
    }
  } else {
    lines.push('Status,Unavailable');
  }
  return lines.join('\n');
}

function downloadCSV(data: AnalyticsData) {
  const csv = toCSV(data);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) {
    return `${sec} ثانیه پیش`;
  }
  const min = Math.floor(sec / 60);
  if (min < 60) {
    return `${min} دقیقه پیش`;
  }
  const hr = Math.floor(min / 60);
  return `${hr} ساعت پیش`;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<DateRange>('all');
  const [lastFetched, setLastFetched] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const latestRequest = useRef(0);

  const fetchData = useCallback(async (r: DateRange) => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?range=${r}`);
      const json = await res.json();
      if (requestId !== latestRequest.current) {
        return;
      }
      if (!res.ok || json.ok !== true) {
        setData(null);
        setLastFetched('');
      } else {
        setData(json);
        setLastFetched(new Date().toISOString());
      }
    } catch {
      if (requestId === latestRequest.current) {
        setData(null);
        setLastFetched('');
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchData(range);
  }, [range, fetchData]);

  useEffect(() => {
    if (!autoRefresh) {
      return;
    }
    const interval = setInterval(() => fetchData(range), 30_000);
    return () => clearInterval(interval);
  }, [autoRefresh, range, fetchData]);

  const pathColumns = [
    { key: 'path', header: 'مسیر', sortable: true },
    {
      key: 'views',
      header: 'رویداد ثبت‌شده',
      sortable: true,
      render: (row: Record<string, unknown>) => Number(row['views']).toLocaleString('fa-IR'),
    },
  ];

  const eventColumns = [
    { key: 'event', header: 'رویداد', sortable: true },
    {
      key: 'count',
      header: 'تعداد',
      sortable: true,
      render: (row: Record<string, unknown>) => Number(row['count']).toLocaleString('fa-IR'),
    },
  ];

  const topPathsForChart = (data?.topPaths ?? [])
    .slice(0, 8)
    .map((p) => ({ label: p.path.replace(/^\//, '').split('/').pop() ?? p.path, value: p.views }));

  const eventsForChart = (data?.topEvents ?? []).map((e) => ({
    label: e.event,
    value: e.count,
  }));

  const categoryForChart = (data?.categoryBreakdown ?? []).map((c) => ({
    label: c.category,
    value: c.views,
  }));

  const dailyForChart = [...(data?.dailyViews ?? [])].reverse().map((d) => ({
    label: d.date,
    value: d.views,
  }));

  const toolFunnel = data?.range === range && data.toolFunnelAvailable ? data.toolFunnel : null;
  const toolStarts = sumRecordedCounts(toolFunnel?.map((item) => item.starts));
  const toolCompletions = sumRecordedCounts(toolFunnel?.map((item) => item.completions));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-(--text-primary)">آمار و تحلیل</h1>
          <p className="mt-1 text-sm text-(--text-muted)">
            منبع: شمارنده‌های ثبت‌شدهٔ سامانه. بازهٔ انتخابی فقط بر شروع و تکمیل ابزار اثر دارد.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {DATE_RANGES.map((dr) => (
            <button
              type="button"
              key={dr.value}
              onClick={() => setRange(dr.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                range === dr.value
                  ? 'bg-primary text-(--text-inverted)'
                  : 'bg-(--surface-2) text-(--text-secondary) hover:bg-(--surface-3)'
              }`}
              aria-pressed={range === dr.value}
            >
              {dr.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-(--text-muted)">
          <span
            className={`inline-block h-2 w-2 rounded-full ${loading ? 'animate-pulse bg-warning' : 'bg-success'}`}
          />
          {data?.lastUpdated
            ? `به‌روزرسانی داده: ${formatTimeAgo(data.lastUpdated)}`
            : 'زمان به‌روزرسانی داده ناموجود است'}
          {lastFetched ? ` · آخرین دریافت: ${formatTimeAgo(lastFetched)}` : null}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`ml-2 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors ${
              autoRefresh ? 'bg-success/10 text-success' : 'bg-(--surface-2) text-(--text-muted)'
            }`}
          >
            {autoRefresh ? 'خودکار' : 'دستی'}
          </button>
        </div>
        {data ? (
          <button
            type="button"
            onClick={() => downloadCSV(data)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-(--surface-2) px-3 py-1.5 text-xs font-medium text-(--text-secondary) transition-colors hover:bg-(--surface-3)"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            خروجی CSV
          </button>
        ) : null}
      </div>

      {data === null && !loading && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 p-4">
          <p className="text-sm font-semibold text-warning">سرویس تحلیل در دسترس نیست</p>
          <p className="mt-1 text-xs text-(--text-muted)">
            دیتابیس یا سرویس تحلیل موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs text-(--text-muted)">بازدید ثبت‌شدهٔ صفحات در همهٔ زمان‌ها</p>
          <p className="mt-1 text-2xl font-black text-(--text-primary)">
            {data?.totalPageViews?.toLocaleString('fa-IR') ?? 'ناموجود'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-(--text-muted)">مسیرها در فهرست ده‌تایی برتر</p>
          <p className="mt-1 text-2xl font-black text-(--text-primary)">
            {data?.topPaths.length.toLocaleString('fa-IR') ?? 'ناموجود'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-(--text-muted)">شروع ثبت‌شدهٔ ابزارها در بازه</p>
          <p className="mt-1 text-2xl font-black text-(--text-primary)">
            {toolFunnel === null ? 'ناموجود' : renderToolCount(toolStarts)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-(--text-muted)">تکمیل ثبت‌شدهٔ ابزارها در بازه</p>
          <p className="mt-1 text-2xl font-black text-(--text-primary)">
            {toolFunnel === null ? 'ناموجود' : renderToolCount(toolCompletions)}
          </p>
        </Card>
      </div>

      {dailyForChart.length > 0 && (
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-bold text-(--text-primary)">
            بازدید ثبت‌شده در ۳۰ روز UTC
          </h3>
          <LineChart data={dailyForChart} height={160} />
        </Card>
      )}
      {data?.dailyViewsAvailable === false && <p role="status">روند روزانه در دسترس نیست.</p>}

      <div className="grid gap-4 md:grid-cols-3">
        {topPathsForChart.length > 0 && (
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-(--text-primary)">
              مسیرهای با بیشترین رویداد ثبت‌شده
            </h3>
            <BarChart data={topPathsForChart} height={180} />
          </Card>
        )}
        {categoryForChart.length > 0 && (
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-(--text-primary)">
              رویداد ثبت‌شده بر اساس دسته‌بندی
            </h3>
            <PieChart data={categoryForChart} size={160} />
          </Card>
        )}
        {eventsForChart.length > 0 && (
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-(--text-primary)">توزیع رویدادها</h3>
            <PieChart data={eventsForChart} size={160} />
          </Card>
        )}
      </div>

      <Card className="p-6">
        <Tabs
          tabs={[
            {
              id: 'paths',
              label: 'رویدادها بر اساس مسیر',
              content: (
                <DataTable
                  columns={pathColumns}
                  data={(data?.topPaths ?? []) as unknown as Record<string, unknown>[]}
                  pageSize={10}
                  searchable
                  searchPlaceholder="جستجوی مسیر..."
                  emptyMessage="داده‌ای موجود نیست"
                />
              ),
            },
            {
              id: 'events',
              label: 'رویدادها',
              content: (
                <DataTable
                  columns={eventColumns}
                  data={(data?.topEvents ?? []) as unknown as Record<string, unknown>[]}
                  pageSize={10}
                  searchable
                  searchPlaceholder="جستجوی رویداد..."
                  emptyMessage="داده‌ای موجود نیست"
                />
              ),
            },
            {
              id: 'tools',
              label: 'شروع و تکمیل ابزار',
              content: (
                <div className="space-y-4">
                  <p className="text-sm text-(--text-muted)">
                    شمارش رخدادهای شروع و تکمیل ابزار در بازهٔ انتخابی، بر اساس روز UTC.
                  </p>
                  {toolFunnel === null ? (
                    <p role="status">دادهٔ شروع و تکمیل ابزار در دسترس نیست.</p>
                  ) : (
                    <DataTable
                      columns={[
                        { key: 'toolId', header: 'ابزار', sortable: true },
                        {
                          key: 'starts',
                          header: 'شروع',
                          sortable: true,
                          render: (row) => renderToolCount(row['starts']),
                        },
                        {
                          key: 'completions',
                          header: 'تکمیل',
                          sortable: true,
                          render: (row) => renderToolCount(row['completions']),
                        },
                        {
                          key: 'outputCopies',
                          header: 'کپی خروجی',
                          sortable: true,
                          render: (row) => renderToolCount(row['outputCopies']),
                        },
                      ]}
                      data={toolFunnel}
                      pageSize={10}
                      emptyMessage="رویدادی در این بازه ثبت نشده است"
                    />
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
