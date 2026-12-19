import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import DeclaredBoard from '@/components/features/market/DeclaredBoard';
import { declaredRates } from '@/lib/server/declared-market';
import { reserveIranFeed } from '@/lib/server/redis';

let saved: string | null = null;
let next = 0;
const start = Date.parse('2026-12-17T09:00:00Z');
let at = start;
const feed = { date: '1405/09/26', time: '12:28', rates: { dollar: 123450, gold: 19300200 } };
const get = vi.fn();
vi.mock('@/lib/server/redis', () => ({
  redisGet: async () => saved,
  redisSet: async (_: string, value: string) => {
    saved = value;
  },
  reserveIranFeed: vi.fn(async () => {
    if (at < next) return false;
    next = at + 75000;
    return true;
  }),
}));
const read = () => declaredRates(() => at);
const html = async () => renderToStaticMarkup(<DeclaredBoard rates={await read()} />);
beforeEach(() => {
  at = start;
  next = 0;
  saved = null;
  get.mockReset().mockImplementation(async () => Response.json(feed));
  vi.stubGlobal('fetch', get);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it('shares one retrieval and keeps prices in toman with Tehran source time', async () => {
  await Promise.all([read(), read(), read()]);
  at += 60000;
  const x = await read();
  expect(get).toHaveBeenCalledTimes(1);
  expect(x.dollar).toMatchObject({ toman: 123450, time: '12:28', freshUntil: start + 90000 });
  expect(x.gold?.toman).toBe(19300200);
  const text = await html();
  expect(text).toContain('۱۲۳٬۴۵۰ تومان');
  expect(text).toContain('1405/09/26 12:28');
  expect(text).toContain('https://nerkh.jahankhahan.shop/');
  expect(text).toContain('اعلام تازه');
});
it('fails closed when the global reservation fails', async () => {
  vi.mocked(reserveIranFeed).mockResolvedValueOnce(false);
  expect(await html()).toContain('ناموجود');
  expect(get).not.toHaveBeenCalled();
});
it('shows a date-only session with no invented clock, bounded by Tehran calendar days', async () => {
  get.mockImplementation(async () => Response.json({ ...feed, time: '' }));
  const text = await html();
  expect(text).toContain('آخرین نرخ جلسه');
  expect(text).not.toContain('12:30');
  at = Date.parse('2026-12-19T20:30:00Z');
  expect(await html()).toContain('ناموجود');
});
it('distinguishes partial failure, outage and expiry without extending the original timestamp', async () => {
  await read();
  at += 75000;
  get.mockResolvedValueOnce(Response.json({ ...feed, rates: { gold: 5000 } }));
  const x = await read();
  expect(x.gold?.toman).toBe(5000);
  expect(x.dollar?.freshUntil).toBe(0);
  get.mockRejectedValue(new Error('offline'));
  at += 75000;
  expect(await html()).toContain('به‌روز نیست');
  at = start + 86400000;
  expect((await read()).gold).toBeNull();
});
it('rejects future, wrong-unit, missing-clock-field and malformed data', async () => {
  for (const patch of [
    { date: '1405/09/27' },
    { time: '13:31' },
    { time: undefined },
    { unit: 'IRR' },
    { rates: { dollar: '12', gold: -3 } },
  ]) {
    at += 75000;
    get.mockResolvedValueOnce(Response.json({ ...feed, ...patch }));
    expect((await read()).dollar).toBeNull();
  }
});
it('never refreshes a stale timestamp by reading it again', async () => {
  at += 600000;
  expect(await html()).toContain('به‌روز نیست');
  at = start + 86400000;
  expect(await html()).toContain('ناموجود');
});
