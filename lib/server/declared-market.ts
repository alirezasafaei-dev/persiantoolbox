import { collect, normalize } from '../../scripts/market/iran-quotes';
import { iranFeedGate, redisGet, redisSet, reserveIranFeed } from './redis';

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

async function readCache(now: () => number) {
  const cache: Cache = {};
  try {
    const saved = JSON.parse((await redisGet(key)) ?? '{}');
    for (const field of fields) {
      if (display(saved?.[field], now())) {
        cache[field] = saved[field];
      }
    }
    const attempt: unknown = saved?.attempt;
    return { cache, attempt };
  } catch {
    return { cache, attempt: undefined };
  }
}

function snapshot(cache: Cache, now: () => number) {
  const at = now();
  return { at, dollar: display(cache.dollar, at), gold: display(cache.gold, at) };
}

async function refresh(cache: Cache, attempt: number, now: () => number) {
  for (const field of fields) {
    const item = cache[field];
    if (item) {
      item.failed = true;
    }
  }
  try {
    const feed = await collect(fetch, () => new Date(now()));
    if (feed.hasClockField) {
      for (const q of feed.quotes) {
        const item = {
          date: q.quoteDateSolarHijri,
          time: q.quoteTime,
          toman: q.toman,
          received: Date.parse(feed.fetchedAt),
          failed: false,
          closed: feed.marketOpen === false,
        };
        if (display(item, now())) {
          cache[q.field] = item;
        }
      }
    }
  } catch {
    /* keep the original receipt time and mark both as outdated */
  }
  // A completed empty attempt is a real outage, even while the 75s gate is held.
  await redisSet(key, JSON.stringify({ ...cache, attempt }), 86400);
  return snapshot(cache, now);
}

// Only the first display fetch needs a loading state. A probe never publishes rates.
async function start(now: () => number) {
  const { cache } = await readCache(now);
  const empty = !cache.dollar && !cache.gold;
  const attempt = now();
  if (await reserveIranFeed(false, attempt)) {
    return { pending: empty, result: refresh(cache, attempt, now) };
  }
  if (empty) {
    const started = Number(await redisGet(iranFeedGate));
    // Re-read after the lock check in case another worker has just finished.
    const current = await readCache(now);
    if (
      !current.cache.dollar &&
      !current.cache.gold &&
      current.attempt !== started &&
      started <= now() &&
      now() < started + waitLimit
    ) {
      return { pending: true, result: waitForFirstResult(started, now) };
    }
    return { pending: false, result: Promise.resolve(snapshot(current.cache, now)) };
  }
  return { pending: false, result: Promise.resolve(snapshot(cache, now)) };
}

// The provider timeout is 10s. Allow one second for validation and publication.
const waitLimit = 11000;
async function waitForFirstResult(started: number, now: () => number) {
  const deadline = started + waitLimit;
  for (let poll = 0; poll < 24; poll++) {
    const remaining = deadline - now();
    if (remaining <= 0) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** poll, 500, remaining)));
    const { cache, attempt } = await readCache(now);
    if (cache.dollar !== undefined || cache.gold !== undefined || attempt === started) {
      return snapshot(cache, now);
    }
  }
  return snapshot({}, now);
}

// Share the first Redis connection and one bounded wait per worker.
let inFlight: ReturnType<typeof start> | undefined;
export function beginDeclaredRates(now = Date.now) {
  if (!inFlight) {
    const clear = () => {
      inFlight = undefined;
    };
    inFlight = start(now).then(
      ({ pending, result }) => ({ pending, result: result.finally(clear) }),
      (error: unknown) => {
        clear();
        throw error;
      },
    );
  }
  return inFlight;
}

export async function declaredRates(now = Date.now) {
  return (await beginDeclaredRates(now)).result;
}
