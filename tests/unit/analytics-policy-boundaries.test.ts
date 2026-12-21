import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/analytics/route';

const fakes = vi.hoisted(() => ({
  ingest: vi.fn(),
  summary: vi.fn(),
  check: vi.fn(),
  limit: vi.fn(),
  log: vi.fn(),
}));

vi.mock('@/lib/analyticsStore', () => ({
  ingestAnalyticsEvents: fakes.ingest,
  getAnalyticsSummary: fakes.summary,
}));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: fakes.check }));
vi.mock('@/lib/server/request-observability', () => ({ logApiEvent: fakes.log }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: fakes.limit,
}));

const url = 'https://example.test/api/analytics';
const event = { event: 'view', timestamp: 1, path: '/tools', metadata: { consentGranted: true } };
function post(body: unknown) {
  return POST(
    new Request(url, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_ID', 'fixture');
  vi.stubEnv('FEATURE_V3_ANALYTICS_POLICY', 'off');
  vi.stubEnv('DATABASE_URL', 'mocked');
  fakes.limit.mockResolvedValue({ allowed: true });
  fakes.ingest.mockResolvedValue({ totalEvents: 1 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('analytics ingestion boundaries', () => {
  it('rejects malformed JSON, oversized bodies and invalid event containers before storage', async () => {
    expect((await post('{')).status).toBe(400);
    expect((await post(' '.repeat(262145))).status).toBe(413);
    expect((await post({ id: 'fixture', events: {} })).status).toBe(403);
    expect((await post(null)).status).toBe(403);
    expect(fakes.ingest).not.toHaveBeenCalled();
  });

  it('rejects the whole batch if any event lacks affirmative consent', async () => {
    for (const unapproved of [
      null,
      {},
      { metadata: 'yes' },
      { metadata: { consentGranted: false } },
    ]) {
      const res = await post({ id: 'fixture', events: [event, unapproved] });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ ok: false, reason: 'CONSENT_REQUIRED' });
    }
    expect(fakes.ingest).not.toHaveBeenCalled();
  });

  it('accepts the maximum consented batch and rejects an additional event', async () => {
    const events = Array.from({ length: 200 }, () => event);
    expect((await post({ id: 'fixture', events })).status).toBe(200);
    expect(fakes.ingest).toHaveBeenCalledWith(events);
    const res = await post({ id: 'fixture', events: [...events, event] });
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ reason: 'TOO_MANY_EVENTS' });
    expect(fakes.ingest).toHaveBeenCalledOnce();
  });

  it('returns the reset time and skips storage when the rate limit is reached', async () => {
    fakes.limit.mockResolvedValueOnce({ allowed: false, resetAt: 150 });
    const res = await post({ id: 'fixture', events: [event] });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ ok: false, reason: 'RATE_LIMITED', resetAt: 150 });
    expect(fakes.ingest).not.toHaveBeenCalled();
  });

  it('still enforces consent when the rate-limit service is unavailable', async () => {
    fakes.limit.mockRejectedValueOnce(new Error('unavailable'));
    const res = await post({ id: 'fixture', events: [{}] });
    expect(res.status).toBe(403);
    expect(fakes.ingest).not.toHaveBeenCalled();
  });
});

describe('analytics summary access', () => {
  it('does not load totals when admin verification fails or analytics is disabled', async () => {
    fakes.check.mockResolvedValueOnce({ ok: false, status: 401 });
    expect((await GET(new Request(url))).status).toBe(401);
    fakes.check.mockRejectedValueOnce(new Error('unavailable'));
    expect((await GET(new Request(url))).status).toBe(503);
    vi.stubEnv('NEXT_PUBLIC_ANALYTICS_ID', undefined);
    fakes.check.mockResolvedValueOnce({ ok: true });
    expect((await GET(new Request(url))).status).toBe(400);
    expect(fakes.summary).not.toHaveBeenCalled();
  });

  it('returns the aggregate only after the configured checks pass', async () => {
    fakes.check.mockResolvedValueOnce({ ok: true });
    fakes.summary.mockResolvedValueOnce({ totalEvents: 42 });
    const res = await GET(new Request(url));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, summary: { totalEvents: 42 } });
    expect(fakes.check).toHaveBeenCalledBefore(fakes.summary);
  });
});
