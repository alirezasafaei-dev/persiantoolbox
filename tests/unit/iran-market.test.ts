import { expect, it, vi } from 'vitest';
import { collect, normalize, toToman, source } from '../../scripts/market/iran-quotes';

const at = new Date('2026-12-17T09:00:00Z');
const sample = { date: '1405/09/26', time: '12:28', rates: { dollar: 123450, gold: 19300200 } };
it('converts only known whole rial and toman inputs without rounding', () => {
  expect(toToman(123450, 'IRR')).toBe(12345);
  expect(toToman(123450, 'toman')).toBe(123450);
  expect(toToman(123457, 'IRR')).toBe(12345.7);
  for (const bad of [0, -5, Infinity, NaN, true, '12', Number.MAX_SAFE_INTEGER + 1])
    expect(toToman(bad, 'toman')).toBeNull();
});
it('keeps reference units, quote time and retrieval time separate, with no display authority', () => {
  const snapshot = normalize(sample, at);
  expect(snapshot.fetchedAt).toBe(at.toISOString());
  expect(snapshot.quotes.map((q) => [q.field, q.toman, q.unit])).toEqual([
    ['dollar', 123450, 'toman'],
    ['gold', 19300200, 'toman'],
  ]);
  expect(snapshot.quotes[0]).toMatchObject({
    quoteDateSolarHijri: sample.date,
    quoteTime: '12:28',
    quoteTimezone: 'Asia/Tehran',
    ageSeconds: 120,
    status: 'recency_unverified',
  });
  expect(snapshot.publishable).toBe(false);
});
it.each(['', '   ', undefined, null])('does not invent a closing time for %s', (time) => {
  const row = normalize({ ...sample, time }, at).quotes[0];
  expect(row).toMatchObject({ quoteTime: null, ageSeconds: null, status: 'last_reported' });
});
it('keeps stale and closed quotes out of current prices', () => {
  expect(normalize({ ...sample, date: '1405/09/25' }, at).quotes[0]?.status).toBe('stale');
  expect(normalize({ ...sample, time: '12:19:59' }, at).quotes[0]?.status).toBe('stale');
  expect(normalize({ ...sample, market_open: false }, at).quotes[0]?.status).toBe('last_reported');
});
it('rejects invalid dates, future clocks, currency substitutes and malformed rates', () => {
  for (const bad of [
    { date: '1405/09/31' },
    { date: '1405/09/27', time: '' },
    { time: '12:31' },
    { time: '25:00' },
    { time: 12 },
    { rates: { usdt: 123, xau: 555 } },
    { rates: { dollar: -1, gold: '123' } },
    { unit: 'IRR' },
  ])
    expect(() => normalize({ ...sample, ...bad }, at)).toThrow();
  expect(normalize({ ...sample, rates: { gold: 5000 } }, at).quotes.map((q) => q.field)).toEqual([
    'gold',
  ]);
});
it('requests the fixed JSON endpoint once and stamps a completed read', async () => {
  const get = vi.fn(async () => Response.json(sample));
  const snapshot = await collect(get, () => at);
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith(source, expect.objectContaining({ redirect: 'error' }));
  expect(snapshot.quotes).toHaveLength(2);
});
it('fails closed on outage, HTTP errors, oversized responses and invalid content', async () => {
  for (const get of [
    async () => {
      throw new Error('offline');
    },
    async () => new Response(null, { status: 503 }),
    async () => new Response('<html>'),
    async () => Response.json({ ...sample, pad: 'x'.repeat(65536) }),
    async () => Response.json({}),
  ])
    await expect(collect(get, () => at)).rejects.toThrow();
});
