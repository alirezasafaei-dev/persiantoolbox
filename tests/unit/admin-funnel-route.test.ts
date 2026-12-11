import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/admin/funnel/route';

const { authorize, query } = vi.hoisted(() => ({ authorize: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: authorize }));
vi.mock('@/lib/server/db', () => ({ query }));

const request = new Request('https://tools.example.test/api/admin/funnel');

describe('admin funnel event report', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    authorize.mockResolvedValue({ ok: true });
  });

  it('separates recorded traffic, completion events, and missing counters', async () => {
    query.mockResolvedValue({
      rows: [
        { key: 'page_view', count: '120', last_updated: 1720000000000 },
        { key: 'tool_start', count: '20' },
        { key: 'tool_complete', count: '0' },
        { key: 'checkout_start', count: '2' },
        { key: 'checkout_complete', count: null },
      ],
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({
      ok: true,
      data: {
        source: 'analytics_counters',
        range: 'all-time',
        lastUpdated: new Date(1720000000000).toISOString(),
        pageViews: 120,
        toolStarts: 20,
        toolCompletions: 0,
        checkoutStarts: 2,
        checkoutCompleteEvents: null,
      },
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.stringMatching(/^SELECT /), [
      ['page_view', 'tool_start', 'tool_complete', 'checkout_start', 'checkout_complete'],
    ]);
  });

  it.each([401, 403])('denies access (%s) before querying counters', async (status) => {
    authorize.mockResolvedValue({ ok: false, status });
    expect((await GET(request)).status).toBe(status);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns unavailable instead of replacing a failed query with zero', async () => {
    query.mockRejectedValue(new Error('synthetic offline database'));
    const response = await GET(request);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, reason: 'COUNTERS_UNAVAILABLE' });
  });
});
