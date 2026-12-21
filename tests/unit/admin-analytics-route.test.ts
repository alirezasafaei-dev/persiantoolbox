import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminFromRequest = vi.fn();
const logApiEvent = vi.fn();
const query = vi.fn();

vi.mock('@/lib/server/adminAuth', () => ({
  requireAdminFromRequest,
}));

vi.mock('@/lib/server/request-observability', () => ({
  logApiEvent,
}));

vi.mock('@/lib/server/db', () => ({
  query,
}));

describe('admin analytics route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminFromRequest.mockResolvedValue({ ok: true, status: 200 });
    query.mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM analytics_summary')) {
        return { rows: [{ total_events: 42, last_updated: 1_720_000_000_000 }] };
      }
      if (sql.includes("FROM analytics_counters WHERE kind = 'event' AND key = 'page_view'")) {
        return { rows: [{ count: 15 }] };
      }
      if (sql.includes("kind = 'path' ORDER BY count DESC LIMIT 10")) {
        return { rows: [{ key: '/writing-tools/persian-writing-studio', count: 12 }] };
      }
      if (sql.includes("kind = 'event' ORDER BY count DESC LIMIT 10")) {
        return { rows: [{ key: 'role_path_click', count: 5 }] };
      }
      if (sql.includes("kind = 'role_track'")) {
        return { rows: [{ key: 'حسابدار', count: 3 }] };
      }
      if (sql.includes("kind = 'role_destination'")) {
        return { rows: [{ key: '/business-tools/document-studio?type=invoice', count: 2 }] };
      }
      if (sql.includes("kind = 'tool_event'")) {
        return {
          rows: [
            { key: 'address-fa-to-en:tool_start', count: 20 },
            { key: 'address-fa-to-en:tool_complete', count: 12 },
            { key: 'address-fa-to-en:tool_output_copy', count: 7 },
            { key: 'date-difference:tool_complete', count: 2 },
          ],
        };
      }
      if (sql.includes("kind = 'path' AND key LIKE $1")) {
        const prefix = String(params?.[0] ?? '');
        if (prefix === '/tools%') {
          return { rows: [{ total: 7 }] };
        }
        if (prefix === '/text-tools%') {
          return { rows: [{ total: 4 }] };
        }
        return { rows: [{ total: 0 }] };
      }
      if (sql.includes("AND key NOT LIKE '/tools%'")) {
        return { rows: [{ total: 9 }] };
      }
      return { rows: [] };
    });
  });

  it('returns aggregate analytics without invalid recorded_at filters', async () => {
    const { GET } = await import('@/app/api/admin/analytics/route');
    const response = await GET(
      new Request('https://persiantoolbox.ir/api/admin/analytics?range=7d'),
    );
    const json = (await response.json()) as {
      totalEvents: number;
      totalPageViews: number;
      rolePathBreakdown: {
        tracks: Array<{ label: string; count: number }>;
        destinations: Array<{ label: string; count: number }>;
      };
      rangeSupported: boolean;
      toolFunnel: Array<{
        toolId: string;
        starts: number;
        completions: number;
        completionRate: number | null;
        outputCopies: number | null;
      }>;
    };

    expect(response.status).toBe(200);
    expect(json.totalEvents).toBe(42);
    expect(json.totalPageViews).toBe(15);
    expect(json.rangeSupported).toBe(true);
    expect(json.toolFunnel).toEqual([
      {
        toolId: 'address-fa-to-en',
        starts: 20,
        completions: 12,
        completionRate: 0.6,
        outputCopies: 7,
      },
      {
        toolId: 'date-difference',
        starts: null,
        completions: 2,
        completionRate: null,
        outputCopies: null,
      },
    ]);
    expect(query.mock.calls).toContainEqual([expect.stringContaining("kind = 'tool_event'"), [7]]);
    expect(json.rolePathBreakdown.tracks).toEqual([{ label: 'حسابدار', count: 3 }]);
    expect(json.rolePathBreakdown.destinations).toEqual([
      { label: '/business-tools/document-studio?type=invoice', count: 2 },
    ]);
    expect(query.mock.calls.every(([sql]) => !String(sql).includes('recorded_at'))).toBe(true);
  });

  it('keeps traffic available if the tool-counter query fails', async () => {
    const read = query.getMockImplementation();
    query.mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes("kind = 'tool_event'")) {
        throw new Error('synthetic tool counter failure');
      }
      return read?.(sql, params);
    });
    const { GET } = await import('@/app/api/admin/analytics/route');
    const response = await GET(
      new Request('https://tools.example.test/api/admin/analytics?range=28d'),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      totalPageViews: 15,
      toolFunnelAvailable: false,
      toolFunnel: [],
    });
  });

  it('distinguishes a missing funnel stage from a recorded zero', async () => {
    const read = query.getMockImplementation();
    query.mockImplementation(async (sql: string, params?: unknown[]) =>
      sql.includes("kind = 'tool_event'")
        ? {
            rows: [
              { key: 'date-difference:tool_start', count: 7 },
              { key: 'address-fa-to-en:tool_complete', count: 0 },
            ],
          }
        : read?.(sql, params),
    );
    const { GET } = await import('@/app/api/admin/analytics/route');
    const response = await GET(new Request('https://tools.example.test/api/admin/analytics'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      toolFunnelAvailable: true,
      toolFunnel: [
        { toolId: 'date-difference', starts: 7, completions: null, completionRate: null },
        { toolId: 'address-fa-to-en', starts: null, completions: 0, completionRate: null },
      ],
    });
  });

  it('returns an unavailable HTTP status and no freshness when counters are down', async () => {
    query.mockRejectedValue(new Error('synthetic database failure'));
    const { GET } = await import('@/app/api/admin/analytics/route');
    const response = await GET(new Request('https://tools.example.test/api/admin/analytics'));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, lastUpdated: null });
  });

  it.each([{ rows: [] }, { rows: [{ count: 0 }] }])(
    'keeps absent and recorded-zero page counters distinct (%j)',
    async ({ rows }) => {
      const read = query.getMockImplementation();
      query.mockImplementation(async (sql: string, params?: unknown[]) => {
        if (sql.includes("kind = 'event' AND key = 'page_view'")) {
          return { rows };
        }
        return read?.(sql, params);
      });
      const { GET } = await import('@/app/api/admin/analytics/route');
      const response = await GET(new Request('https://tools.example.test/api/admin/analytics'));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        totalPageViews: rows.length ? 0 : null,
      });
    },
  );
});
