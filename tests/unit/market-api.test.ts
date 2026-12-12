import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/logger', () => ({ logger: { error: vi.fn() } }));
const rates = { USD: 1, EUR: 0.9, GBP: 0.8, AED: 3.67, TRY: 40, IRR: 1000000 };
let currency: unknown;
let crypto: unknown;
let gold: unknown;
async function fixtureResponse(url: string) {
  let payload = crypto;
  if (url.includes('exchangerate')) payload = currency;
  if (url.includes('tether-gold')) payload = gold;
  return { ok: true, json: async () => payload };
}
const fetchSource = vi.fn(fixtureResponse);
beforeEach(() => {
  vi.resetModules();
  fetchSource.mockReset().mockImplementation(fixtureResponse);
  currency = { rates };
  crypto = {
    bitcoin: { usd: 80000, usd_24h_change: 1 },
    ethereum: { usd: 3000, usd_24h_change: -1 },
  };
  gold = { 'tether-gold': { usd: 3000, usd_24h_change: 0 } };
  vi.stubGlobal('fetch', fetchSource);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([{}, { rates: { ...rates, IRR: -1 } }, { rates: { ...rates, EUR: '0.9' } }])(
  'rejects an invalid currency snapshot instead of labelling default rates live: %j',
  async (payload) => {
    currency = payload;
    const { GET } = await import('@/app/api/market/route');
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-expose-headers')).toBe('Retry-After');
    expect(response.headers.get('retry-after')).toBe('30');
    expect(await response.json()).toMatchObject({ ok: false });
  },
);
it('rejects a missing crypto quote', async () => {
  crypto = {};
  const { GET } = await import('@/app/api/market/route');
  expect((await GET()).status).toBe(503);
});
it.each([Number.MAX_VALUE, Number.MIN_VALUE])(
  'rejects an invalid derived gold price from finite positive inputs: %s',
  async (price) => {
    gold = { 'tether-gold': { usd: price, usd_24h_change: 0 } };
    const { GET } = await import('@/app/api/market/route');
    expect((await GET()).status).toBe(503);
  },
);
it('shares concurrent refresh work and preserves the original timestamp on upstream failure', async () => {
  vi.useFakeTimers();
  const { GET } = await import('@/app/api/market/route');
  const responses = await Promise.all([GET(), GET(), GET()]);
  expect(fetchSource).toHaveBeenCalledTimes(3);
  const initial = await responses[0].json();
  expect(initial.data.freshness).toBe('live');
  expect((await (await GET()).json()).data.freshness).toBe('cached');
  vi.advanceTimersByTime(5 * 60 * 1000 + 1);
  currency = {};
  const stale = await (await GET()).json();
  expect(stale.data.freshness).toBe('stale');
  expect(stale.data.timestamp).toBe(initial.data.timestamp);
  expect(stale.data.currencies.IRR.rate).toBe(1000000);
  await GET();
  expect(fetchSource).toHaveBeenCalledTimes(6);
});

it('serves an independent reference rate even when both CoinGecko calls time out', async () => {
  fetchSource.mockImplementation(async (url) => {
    if (url.includes('coingecko')) throw new DOMException('Timed out', 'TimeoutError');
    return fixtureResponse(url);
  });
  const { GET } = await import('@/app/api/market/route');
  const req = new Request('https://example.test/api/market?scope=fx');
  const [first, second] = await Promise.all([GET(req), GET(req)]);
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(fetchSource).toHaveBeenCalledTimes(1);
  expect(await first.json()).toMatchObject({
    ok: true,
    data: {
      currencies: { IRR: { rate: 1000000 } },
      sources: ['exchangerate-api'],
      freshness: 'live',
    },
  });
  expect(await (await GET(req)).json()).toMatchObject({
    ok: true,
    data: { freshness: 'cached' },
  });
  expect((await GET()).status).toBe(503);
});

it('keeps reference FX unavailable when IRR is invalid and bounds retries', async () => {
  vi.useFakeTimers();
  currency = { rates: { ...rates, IRR: 0 } };
  const { GET } = await import('@/app/api/market/route');
  const req = new Request('https://example.test/api/market?scope=fx');
  const get = () => GET(req);
  expect((await get()).status).toBe(503);
  expect((await get()).headers.get('retry-after')).toBe('30');
  expect(fetchSource).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(31000);
  currency = { rates };
  expect((await get()).status).toBe(200);
});
