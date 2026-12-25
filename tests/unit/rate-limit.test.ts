import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeRateLimitKey, rateLimit } from '@/lib/server/rateLimit';
import { query } from '@/lib/server/db';

vi.mock('@/lib/server/db', () => ({
  query: vi.fn(),
}));

vi.mock('@/lib/server/redis', () => ({
  redisGet: vi.fn().mockResolvedValue(null),
  redisSet: vi.fn().mockResolvedValue(undefined),
  redisDel: vi.fn().mockResolvedValue(undefined),
  redisIncr: vi.fn().mockResolvedValue(-1),
  redisIsAvailable: vi.fn().mockReturnValue(false),
}));

const mockQuery = vi.mocked(query);

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  delete process.env['RATE_LIMIT_LOG'];
});

describe('makeRateLimitKey', () => {
  it('uses the final proxy-added forwarded IP when X-Real-IP is absent', () => {
    const request = new Request('http://localhost/api', {
      headers: {
        'x-forwarded-for': '10.0.0.1, 10.0.0.2',
      },
    });
    expect(makeRateLimitKey('history', request, 'u1')).toBe('history:u1:10.0.0.2');
  });

  it('prefers the proxy-overwritten real IP', () => {
    const request = new Request('http://localhost/api', {
      headers: { 'x-real-ip': '10.0.0.3', 'x-forwarded-for': '10.0.0.1, 10.0.0.3' },
    });
    expect(makeRateLimitKey('history', request)).toBe('history:10.0.0.3');
  });

  it('falls back to unknown when no IP headers exist', () => {
    const request = new Request('http://localhost/api');
    expect(makeRateLimitKey('history', request)).toBe('history:unknown');
  });
});

describe('rateLimit', () => {
  it('allows first request in a new window', async () => {
    const now = Date.now();
    mockQuery.mockResolvedValue({
      rows: [{ key: 'k1', count: 1, window_start: now }],
      rowCount: 1,
    } as never);

    const result = await rateLimit('k1', { limit: 2, windowMs: 1000 });
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(1);
  });

  it('blocks when count is over limit and logs metric when enabled', async () => {
    process.env['RATE_LIMIT_LOG'] = 'true';
    const now = Date.now();
    mockQuery.mockResolvedValueOnce({
      rows: [{ key: 'k2', count: 4, window_start: now }],
      rowCount: 1,
    } as never);
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);

    const result = await rateLimit('k2', { limit: 3, windowMs: 60_000 });
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });
});
