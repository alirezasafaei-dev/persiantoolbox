import { isValidJalaliDate, jalaliToGregorian } from '../../features/date-tools/date-tools.logic';

export const source = 'https://nerkh.jahankhahan.shop/data/live.json';
const fields = { dollar: 'USD_TEHRAN', gold: 'GOLD_18K_PER_GRAM' } as const;
const maxBytes = 65536;
const staleAfterSeconds = 600; // Internal screening only. No provider SLA or live status.

export function toToman(value: unknown, unit: 'IRR' | 'toman') {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    return null;
  }
  return unit === 'IRR' ? value / 10 : value;
}
function record(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function normalize(payload: unknown, received: Date) {
  if (!record(payload) || !record(payload['rates'])) {
    throw new Error('Missing market feed');
  }
  const { date, time, rates, unit } = payload;
  // The documented JSON uses toman. Never guess from magnitude or rescale an unexpected feed.
  if (unit !== undefined && unit !== 'toman') {
    throw new Error('Unexpected quote unit');
  }
  if (typeof date !== 'string' || !/^14\d{2}\/\d{2}\/\d{2}$/.test(date)) {
    throw new Error('Invalid quote date');
  }
  const year = Number(date.slice(0, 4)),
    month = Number(date.slice(5, 7)),
    day = Number(date.slice(8));
  if (!isValidJalaliDate({ year, month, day })) {
    throw new Error('Invalid quote date');
  }
  if (time !== null && time !== undefined && typeof time !== 'string') {
    throw new Error('Invalid quote clock');
  }
  const clock = typeof time === 'string' ? time.trim() || null : null;
  if (clock && !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(clock)) {
    throw new Error('Invalid quote clock');
  }
  const g = jalaliToGregorian(year, month, day);
  // Modern Iranian standard time, no DST since 1402. Midnight is used only to reject future dates.
  if (year < 1402) {
    throw new Error('Unsupported historical offset');
  }
  const midnight = Date.UTC(g.year, g.month - 1, g.day) - 210 * 60000;
  const seconds = clock
    ? Number(clock.slice(0, 2)) * 3600 + Number(clock.slice(3, 5)) * 60 + Number(clock.slice(6))
    : 0;
  const elapsed = Math.floor((received.getTime() - midnight) / 1000) - seconds;
  if (!Number.isFinite(elapsed) || elapsed < 0) {
    throw new Error('Future quote');
  }
  const ageSeconds = clock ? elapsed : null;
  let status = 'recency_unverified';
  if (ageSeconds === null || payload['market_open'] === false) {
    status = 'last_reported';
  }
  if (ageSeconds !== null && ageSeconds > staleAfterSeconds) {
    status = 'stale';
  }
  const quotes = (['dollar', 'gold'] as const).flatMap((field) => {
    const toman = toToman(rates[field], 'toman');
    if (toman === null) {
      return [];
    }
    return [
      {
        field,
        symbol: fields[field],
        toman,
        unit: 'toman',
        quoteDateSolarHijri: date,
        quoteTime: clock,
        quoteTimezone: 'Asia/Tehran',
        ageSeconds,
        status,
      },
    ];
  });
  if (!quotes.length) {
    throw new Error('No usable quote');
  }
  return {
    source,
    attribution: 'https://nerkh.jahankhahan.shop/',
    fetchedAt: received.toISOString(),
    sourceDayStart: midnight,
    hasClockField: time !== undefined,
    publishable: false,
    marketOpen: typeof payload['market_open'] === 'boolean' ? payload['market_open'] : null,
    quotes,
  };
}

export async function collect(get: typeof fetch = fetch, now = () => new Date()) {
  const response = await get(source, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });
  if (
    !response.ok ||
    !response.body ||
    response.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json'
  ) {
    throw new Error('Source unavailable');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0,
    text = '';
  try {
    let chunk = await reader.read();
    while (!chunk.done) {
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        throw new Error('Source payload too large');
      }
      text += decoder.decode(chunk.value, { stream: true });
      chunk = await reader.read();
    }
    return normalize(JSON.parse(text + decoder.decode()), now());
  } finally {
    await reader.cancel();
  }
}
