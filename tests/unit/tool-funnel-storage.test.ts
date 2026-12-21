import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();
const txQuery = vi.fn();
const withTransaction = vi.fn(async (callback: (queryFn: typeof txQuery) => Promise<unknown>) =>
  callback(txQuery),
);

vi.mock('@/lib/server/db', () => ({ query, withTransaction }));

describe('tool funnel aggregate storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env['ANALYTICS_STORAGE'] = 'postgres';
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    txQuery.mockResolvedValue({ rows: [], rowCount: 1 });
  });

  it.each(['tool_start', 'tool_complete', 'tool_output_copy'])(
    'stores a safe per-tool daily counter for %s',
    async (event) => {
      const { ingestAnalyticsEvents } = await import('@/lib/analyticsStore');

      await ingestAnalyticsEvents([
        {
          event,
          timestamp: Date.now(),
          path: '/text-tools/address-fa-to-en?utm_campaign=test',
          metadata: {
            consentGranted: true,
            tool_id: 'address-fa-to-en',
            category: 'text-tools',
            address: 'خیابان خصوصی کاربر',
          },
        },
      ]);

      const calls = JSON.stringify(txQuery.mock.calls);
      expect(calls).toContain('tool_event');
      expect(calls).toContain(`address-fa-to-en:${event}`);
      expect(calls).not.toContain('خیابان خصوصی کاربر');
      expect(calls).not.toContain('utm_campaign=test');
    },
  );
});
