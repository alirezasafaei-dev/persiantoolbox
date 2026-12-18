import { NextResponse } from 'next/server';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import { logApiEvent } from '@/lib/server/request-observability';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type CategoryMeta = { id: string; name: string; path: string };

type CounterRow = { key: string; count: string | number };

function rangeToDays(range: string): number | null {
  if (range === 'today') {
    return 1;
  }
  if (range === '7d') {
    return 7;
  }
  if (range === '28d') {
    return 28;
  }
  if (range === '30d') {
    return 30;
  }
  return null;
}

const CATEGORIES: CategoryMeta[] = [
  { id: 'pdf-tools', name: 'ابزارهای PDF', path: '/pdf-tools' },
  { id: 'image-tools', name: 'ابزارهای تصویر', path: '/image-tools' },
  { id: 'date-tools', name: 'ابزارهای تاریخ', path: '/date-tools' },
  { id: 'text-tools', name: 'ابزارهای متنی', path: '/text-tools' },
  { id: 'finance-tools', name: 'ابزارهای مالی', path: '/tools' },
  { id: 'validation-tools', name: 'ابزارهای اعتبارسنجی', path: '/validation-tools' },
];

export async function GET(request: Request) {
  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status });
  }

  logApiEvent(request, { route: 'admin.analytics.get', event: 'request' });

  const url = new URL(request.url);
  const range = url.searchParams.get('range') ?? 'all';

  try {
    const summary = await getAnalyticsSummary(range);
    return NextResponse.json(summary, {
      status: summary.ok ? 200 : 503,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'ANALYTICS_UNAVAILABLE',
        message: 'خطا در دریافت آمار تحلیلی. دیتابیس یا سرویس تحلیل در دسترس نیست.',
      },
      { status: 503 },
    );
  }
}

async function getAnalyticsSummary(range: string) {
  try {
    const { query } = await import('@/lib/server/db');
    const rangeDays = rangeToDays(range);
    const summaryResult = await query<{
      total_events: string | number;
      last_updated: string | number | null;
    }>('SELECT total_events, last_updated FROM analytics_summary WHERE id = 1');
    const pageViewResult = await query<{ count: string | number }>(
      "SELECT count FROM analytics_counters WHERE kind = 'event' AND key = 'page_view'",
    );
    const topPathsResult = await query<CounterRow>(
      "SELECT key, count FROM analytics_counters WHERE kind = 'path' ORDER BY count DESC LIMIT 10",
    );
    const topPaths = topPathsResult.rows.map((r: Record<string, unknown>) => ({
      path: r['key'],
      views: Number(r['count']),
    }));

    const topEventsResult = await query<CounterRow>(
      "SELECT key, count FROM analytics_counters WHERE kind = 'event' ORDER BY count DESC LIMIT 10",
    );
    const topEvents = topEventsResult.rows.map((r: Record<string, unknown>) => ({
      event: r['key'],
      count: Number(r['count']),
    }));

    const roleTrackResult = await query<CounterRow>(
      "SELECT key, count FROM analytics_counters WHERE kind = 'role_track' ORDER BY count DESC LIMIT 10",
    );
    const roleDestinationResult = await query<CounterRow>(
      "SELECT key, count FROM analytics_counters WHERE kind = 'role_destination' ORDER BY count DESC LIMIT 10",
    );
    const toolEventResult = await (
      rangeDays
        ? query<CounterRow>(
            `SELECT key, SUM(count) AS count FROM analytics_daily
           WHERE kind = 'tool_event'
             AND date::date BETWEEN (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - ($1::int - 1)
                                AND (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
           GROUP BY key ORDER BY count DESC`,
            [rangeDays],
          )
        : query<CounterRow>(
            "SELECT key, count FROM analytics_counters WHERE kind = 'tool_event' ORDER BY count DESC",
          )
    ).catch(() => null);
    const toolCounts = new Map<
      string,
      { starts: number | null; completions: number | null; outputCopies: number | null }
    >();
    for (const row of toolEventResult?.rows ?? []) {
      const match = row.key.match(/^([a-z0-9-]+):(tool_start|tool_complete|tool_output_copy)$/);
      if (!match) {
        continue;
      }
      const toolId = match[1] as string;
      const counts = toolCounts.get(toolId) ?? {
        starts: null,
        completions: null,
        outputCopies: null,
      };
      if (match[2] === 'tool_start') {
        counts.starts = Number(row.count);
      } else if (match[2] === 'tool_complete') {
        counts.completions = Number(row.count);
      } else {
        counts.outputCopies = Number(row.count);
      }
      toolCounts.set(toolId, counts);
    }
    const toolFunnel = [...toolCounts.entries()].map(([toolId, counts]) => ({
      toolId,
      ...counts,
      completionRate:
        counts.starts !== null && counts.starts > 0 && counts.completions !== null
          ? Math.round((counts.completions / counts.starts) * 10_000) / 10_000
          : null,
    }));

    const categoryBreakdown: Array<{ category: string; views: number }> = [];
    for (const cat of CATEGORIES) {
      const catResult = await query(
        "SELECT SUM(count) as total FROM analytics_counters WHERE kind = 'path' AND key LIKE $1",
        [`${cat.path}%`],
      );
      const catTotal = Number(catResult.rows[0]?.['total'] ?? 0);
      if (catTotal > 0) {
        categoryBreakdown.push({ category: cat.name, views: catTotal });
      }
    }
    const otherResult = await query(
      `SELECT SUM(count) as total FROM analytics_counters
       WHERE kind = 'path'
       AND key NOT LIKE '/tools%'
       AND key NOT LIKE '/pdf-tools%'
       AND key NOT LIKE '/image-tools%'
       AND key NOT LIKE '/date-tools%'
       AND key NOT LIKE '/text-tools%'
       AND key NOT LIKE '/validation-tools%'
      `,
    );
    const otherTotal = Number(otherResult.rows[0]?.['total'] ?? 0);
    if (otherTotal > 0) {
      categoryBreakdown.push({ category: 'سایر', views: otherTotal });
    }

    const summaryRow = summaryResult.rows[0] ?? null;
    const lastUpdatedAt =
      summaryRow && summaryResult.rows[0]?.['last_updated'] !== null
        ? new Date(Number(summaryResult.rows[0]?.['last_updated'])).toISOString()
        : null;

    // Daily views from analytics_daily table
    let dailyViews: Array<{ date: string; views: number }> = [];
    let dailyViewsAvailable = true;
    try {
      const dailyResult = await query<{ date: string; views: string | number }>(
        `SELECT date, SUM(count) as views FROM analytics_daily
         WHERE kind = 'event' AND key = 'page_view'
           AND date::date >= (NOW() AT TIME ZONE 'UTC')::date - 29
         GROUP BY date ORDER BY date ASC`,
      );
      dailyViews = dailyResult.rows.map((r) => ({
        date: r.date,
        views: Number(r.views),
      }));
    } catch {
      dailyViewsAvailable = false;
    }

    return {
      ok: true,
      totalEvents: summaryRow ? Number(summaryRow.total_events) : 0,
      totalPageViews: pageViewResult.rows[0] ? Number(pageViewResult.rows[0].count) : null,
      dailyViewsAvailable,
      topPaths,
      topEvents,
      dailyViews,
      categoryBreakdown,
      rolePathBreakdown: {
        tracks: roleTrackResult.rows.map((row) => ({
          label: row.key,
          count: Number(row.count),
        })),
        destinations: roleDestinationResult.rows.map((row) => ({
          label: row.key,
          count: Number(row.count),
        })),
      },
      toolFunnel,
      toolFunnelAvailable: toolEventResult !== null,
      range,
      rangeSupported: range === 'all' || rangeDays !== null,
      rangeScope: rangeDays ? 'toolFunnel' : 'all-time aggregates',
      lastUpdated: lastUpdatedAt,
    };
  } catch {
    return {
      ok: false,
      error: 'ANALYTICS_QUERY_FAILED',
      message: 'خطا در اجرای کوئری تحلیلی.',
      range,
      rangeSupported: range === 'all' || rangeToDays(range) !== null,
      rangeScope: rangeToDays(range) ? 'toolFunnel' : 'all-time aggregates',
      lastUpdated: null,
    };
  }
}
