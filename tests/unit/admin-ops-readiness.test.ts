import { afterEach, expect, it, vi } from 'vitest';
import { GET as readPublicReadiness } from '@/app/api/ready/route';
import { getOpsDashboardSnapshot } from '@/lib/admin/opsDashboard';
import { query } from '@/lib/server/db';

vi.mock('@/lib/server/db', () => ({ query: vi.fn().mockResolvedValue({ rows: [{ ping: 1 }] }) }));
vi.mock('@/lib/server/siteSettings', () => ({
  getPublicSiteSettings: vi.fn().mockResolvedValue({}),
}));
vi.mock('@/lib/analyticsStore', () => ({
  getAnalyticsSummary: vi.fn().mockRejectedValue(new Error('synthetic unavailable analytics')),
}));

afterEach(() => vi.unstubAllEnvs());

it.each([
  ['true', 503],
  ['false', 200],
] as const)(
  'reports public readiness in operations when Redis required is %s',
  async (required, status) => {
    vi.stubEnv('DATABASE_URL', 'postgresql://fixture.example.test/unused');
    vi.stubEnv('REDIS_URL', '');
    vi.stubEnv('REDIS_REQUIRED', required);
    vi.mocked(query).mockResolvedValue({
      rows: [{ ping: 1 }],
      command: 'SELECT',
      rowCount: 1,
      oid: 0,
      fields: [],
    });
    const publicResponse = await readPublicReadiness();
    const snapshot = await getOpsDashboardSnapshot();
    expect(publicResponse.status).toBe(status);
    expect(snapshot.dependencies.database.ok).toBe(true);
    expect(snapshot.serviceHealth.health.ok).toBe(true);
    expect(snapshot.serviceHealth.ready).toMatchObject({ ok: status === 200, status });
  },
);
