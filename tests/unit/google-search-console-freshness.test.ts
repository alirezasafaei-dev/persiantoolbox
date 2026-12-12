import { afterEach, expect, it, vi } from 'vitest';
import { getSearchPerformance } from '@/lib/server/google-search-console';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('googleapis', () => ({
  google: {
    auth: { GoogleAuth: class {} },
    searchconsole: () => ({ searchanalytics: { query } }),
  },
}));

afterEach(() => {
  query.mockReset();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function prepare() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-07-18T04:00:00Z'));
  vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', 'test-only.json');
  vi.stubEnv('GOOGLE_SEARCH_CONSOLE_SITE_URL', 'sc-domain:persiantoolbox.ir');
}

it('anchors both finalized windows to the last reporting date in Pacific time', async () => {
  prepare();
  query.mockImplementation(async ({ requestBody }) => ({
    data: { rows: requestBody.dimensions?.[0] === 'date' ? [{ keys: ['2026-07-14'] }] : [] },
  }));
  const result = await getSearchPerformance({ page: '/date-tools/date-difference' });
  expect(query.mock.calls[0]?.[0].requestBody).toMatchObject({
    startDate: '2026-07-08',
    endDate: '2026-07-17',
    dimensions: ['date'],
    dataState: 'final',
  });
  expect(query.mock.calls[0]?.[0].requestBody.dimensionFilterGroups).toBeUndefined();
  expect(result.windows).toEqual({
    current: { startDate: '2026-06-17', endDate: '2026-07-14' },
    previous: { startDate: '2026-05-20', endDate: '2026-06-16' },
  });
});

it('does not request comparison totals when no recent final days are returned', async () => {
  prepare();
  query.mockResolvedValue({ data: { rows: [] } });
  const result = await getSearchPerformance();
  expect(result).toMatchObject({ ok: true, windows: null, totals: null });
  expect(query).toHaveBeenCalledTimes(1);
});
