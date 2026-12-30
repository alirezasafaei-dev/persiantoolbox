import { setTimeout as delay } from 'node:timers/promises';

const parseSitemapLocs = (xml) => {
  const matches = xml.match(/<loc>([^<]+)<\/loc>/gi) ?? [];
  return matches.map((match) => match.replace(/<\/?loc>/gi, '').trim()).filter(Boolean);
};

function retryDelayMs(header, responseDate) {
  if (/^\d+$/.test(header)) return Number(header) * 1000;
  // A fast local clock must not shorten an HTTP-date cooldown. If the origin
  // supplies Date, honor at least the interval between its two timestamps.
  const sentAt = Date.parse(responseDate ?? '');
  const now = Date.now();
  return Date.parse(header) - (Number.isFinite(sentAt) ? Math.min(sentAt, now) : now);
}

export function createSitemapAuditClient({ baseUrl, timeoutMs, userAgent = '' }) {
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password)
    throw new Error('invalid audit origin');
  const { origin } = base;
  const www = new URL(origin);
  if (!www.hostname.startsWith('www.')) www.hostname = 'www.' + www.hostname;
  const sitemapUrl = new URL('/sitemap.xml', base).href;

  // Serialize start reservations, not responses. Workers waking from independent
  // timers can overtake the first URL and send traffic before its 429 is observed.
  let starts = Promise.resolve();
  let nextStart = 0;
  let nextBlogStart = 0;
  let retryAt = 0;
  let stopForCooldown = false;
  let throttledResponses = 0;
  const reserveStart = async (url) => {
    const pathname = new URL(url).pathname;
    const blog = pathname === '/blog' || pathname.startsWith('/blog/');
    for (;;) {
      if (stopForCooldown) throw new Error('audit stopped for Retry-After');
      const now = performance.now();
      const wait = Math.max(nextStart, blog ? nextBlogStart : 0, retryAt) - now;
      if (wait <= 0) {
        nextStart = now + 200;
        if (blog) nextBlogStart = now + 1000;
        return;
      }
      await delay(Math.ceil(wait));
    }
  };

  const waitForStart = (url) => {
    starts = starts.then(() => reserveStart(url));
    return starts;
  };

  const recordThrottle = (response) => {
    throttledResponses++;
    const header = response.headers.get('retry-after')?.trim() ?? '';
    const now = performance.now();
    const ms = retryDelayMs(header, response.headers.get('date'));
    const wait = Number.isNaN(ms) ? 5000 : Math.max(1000, ms);
    console.warn('[audit] 429 Retry-After pause_ms=' + wait);
    if (wait > 60000) {
      // Exit 2 also stops an outer workflow retry. Never shorten the cooldown.
      stopForCooldown = true;
    } else {
      retryAt = Math.max(retryAt, now + wait);
    }
  };

  const fetchText = async (url, { variant = false } = {}) => {
    const target = new URL(url);
    if (
      (variant && !www.hostname.startsWith('www.')) ||
      target.origin !== (variant ? www.origin : origin) ||
      target.username ||
      target.password
    ) {
      throw new Error('request outside the audit origin');
    }
    for (let attempt = 0; ; attempt++) {
      await waitForStart(url);
      const response = await fetch(url, {
        redirect: 'manual',
        headers: userAgent ? { 'user-agent': userAgent } : {},
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 429) recordThrottle(response);
      const text = await response.text();
      if (response.status !== 429 || attempt > 0 || stopForCooldown) return { response, text };
    }
  };

  const auditInput = async (url) => {
    const { response, text } = await fetchText(url);
    if (response.status !== 200 || !text.trim()) {
      throw new Error(new URL(url).pathname + ' unavailable, status:' + response.status);
    }
    return text;
  };

  const readSitemap = async () => {
    const sitemapLocs = parseSitemapLocs(await auditInput(sitemapUrl));
    if (!sitemapLocs.length) throw new Error('sitemap has no URLs');
    for (const loc of sitemapLocs) {
      const target = new URL(loc);
      if (target.origin !== origin || target.username || target.password) {
        throw new Error('sitemap entry outside the audit origin');
      }
    }
    return sitemapLocs;
  };

  const finish = async () => {
    if (stopForCooldown) {
      process.exitCode = 2;
      return;
    }
    while (retryAt > performance.now()) {
      await delay(Math.ceil(retryAt - performance.now()));
    }
  };

  return {
    origin,
    sitemapUrl,
    fetchText,
    auditInput,
    readSitemap,
    finish,
    get throttledResponses() {
      return throttledResponses;
    },
  };
}

export const runAuditQueue = async (items, worker, concurrency) => {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1)
    throw new Error('invalid audit concurrency');
  const results = [];
  let cursor = 0;

  const runners = Array.from({ length: Math.min(items.length, concurrency, 6) }, async () => {
    while (cursor < items.length) {
      const currentIndex = cursor;
      cursor += 1;
      results[currentIndex] = await worker(items[currentIndex]);
    }
  });

  await Promise.all(runners);
  return results;
};
