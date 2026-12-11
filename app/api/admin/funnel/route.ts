import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import { query } from '@/lib/server/db';
import { ANALYTICS_EVENTS } from '@/shared/analytics/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EVENT_KEYS = [
  'page_view',
  ANALYTICS_EVENTS.TOOL_START,
  ANALYTICS_EVENTS.TOOL_COMPLETE,
  ANALYTICS_EVENTS.CHECKOUT_START,
  ANALYTICS_EVENTS.CHECKOUT_COMPLETE,
] as const;

function reply(body: object, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: Request) {
  try {
    const admin = await requireAdminFromRequest(request);
    if (!admin.ok) {
      return reply({ ok: false }, admin.status);
    }
    const { rows } = await query<{
      key: string;
      count: string | number;
      last_updated: string | number | null;
    }>(
      `SELECT selected.key, counters.count, summary.last_updated
       FROM unnest($1::text[]) AS selected(key)
       LEFT JOIN analytics_counters counters ON counters.kind = 'event' AND counters.key = selected.key
       LEFT JOIN analytics_summary summary ON summary.id = 1`,
      [[...EVENT_KEYS]],
    );
    const recorded = new Map(rows.map((row) => [row.key, row.count]));
    if (rows.length !== EVENT_KEYS.length || EVENT_KEYS.some((key) => !recorded.has(key))) {
      return reply({ ok: false, reason: 'COUNTERS_UNAVAILABLE' }, 503);
    }
    const metric = (key: (typeof EVENT_KEYS)[number]) => {
      const count = recorded.get(key);
      if (count === null || count === undefined) {
        return null;
      }
      const parsed = Number(count);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    };
    const lastUpdated = rows[0]?.last_updated;
    return reply(
      {
        ok: true,
        data: {
          source: 'analytics_counters',
          range: 'all-time',
          lastUpdated:
            lastUpdated === null || lastUpdated === undefined
              ? null
              : new Date(Number(lastUpdated)).toISOString(),
          pageViews: metric('page_view'),
          toolStarts: metric(ANALYTICS_EVENTS.TOOL_START),
          toolCompletions: metric(ANALYTICS_EVENTS.TOOL_COMPLETE),
          checkoutStarts: metric(ANALYTICS_EVENTS.CHECKOUT_START),
          checkoutCompleteEvents: metric(ANALYTICS_EVENTS.CHECKOUT_COMPLETE),
        },
      },
      200,
    );
  } catch {
    return reply({ ok: false, reason: 'COUNTERS_UNAVAILABLE' }, 503);
  }
}
