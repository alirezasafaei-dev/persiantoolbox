import { collect, normalize } from '../../scripts/market/iran-quotes';
import { redisGet, redisSet, reserveIranFeed } from './redis';

const key = 'pt:nerkh:display:v1';
const fields = ['dollar', 'gold'] as const;
type Field = (typeof fields)[number];
type Item = {
  date: string;
  time: string | null;
  toman: number;
  received: number;
  failed: boolean;
  closed: boolean;
};
type Cache = Partial<Record<Field, Item>>;
const minute = 60000;
const day = 1440 * minute;

// Revalidate storage and recompute age on every render, including cache hits.
export function display(item: Item | undefined, now: number) {
  if (
    !item ||
    typeof item.received !== 'number' ||
    !Number.isFinite(item.received) ||
    now < item.received ||
    now - item.received >= day ||
    item.time === undefined
  ) {
    return null;
  }
  try {
    const checked = normalize(
      { date: item.date, time: item.time, rates: { dollar: item.toman } },
      new Date(item.received),
    );
    const q = checked.quotes[0];
    if (!q) {
      return null;
    }
    const sourceTime =
      q.ageSeconds === null ? null : Math.floor(item.received / 1000) * 1000 - q.ageSeconds * 1000;
    const end = sourceTime === null ? checked.sourceDayStart + 3 * day : sourceTime + day;
    const expires = Math.min(end, item.received + day);
    if (now >= expires) {
      return null;
    }
    const freshUntil = Math.min(
      item.received + 90000,
      q.quoteTime ? end - day + 10 * minute : expires,
    );
    return {
      toman: q.toman,
      date: q.quoteDateSolarHijri,
      time: q.quoteTime,
      expires,
      freshUntil: item.failed ? 0 : freshUntil,
      session: !q.quoteTime || item.closed,
    };
  } catch {
    return null;
  }
}

export async function declaredRates(now = Date.now) {
  const cache: Cache = {};

  try {
    const saved = JSON.parse((await redisGet(key)) ?? '{}');
    for (const field of fields) {
      if (display(saved?.[field], now())) {
        cache[field] = saved[field];
      }
    }
  } catch {
    /* discard invalid cache */
  }
  if (await reserveIranFeed()) {
    for (const field of fields) {
      const item = cache[field];
      if (item) {
        item.failed = true;
      }
    }
    try {
      const snapshot = await collect(fetch, () => new Date(now()));
      if (snapshot.hasClockField) {
        for (const q of snapshot.quotes) {
          const item = {
            date: q.quoteDateSolarHijri,
            time: q.quoteTime,
            toman: q.toman,
            received: Date.parse(snapshot.fetchedAt),
            failed: false,
            closed: snapshot.marketOpen === false,
          };
          if (display(item, now())) {
            cache[q.field] = item;
          }
        }
      }
    } catch {
      /* keep the original receipt time and mark both as outdated */
    }
    await redisSet(key, JSON.stringify(cache), 86400);
  }
  const at = now();
  return { at, dollar: display(cache.dollar, at), gold: display(cache.gold, at) };
}
