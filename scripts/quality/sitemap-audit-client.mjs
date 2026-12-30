import { setTimeout as delay } from 'node:timers/promises';

const parseSitemapLocs = (xml) => {
  const matches = xml.match(/<loc>([^<]+)<\/loc>/gi) ?? [];
  return matches.map((match) => match.replace(/<\/?loc>/gi, '').trim()).filter(Boolean);
};

export function createSitemapAuditClient({ baseUrl, timeoutMs, userAgent = '' }) {
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password)
    throw new Error('invalid audit origin');
  const { origin } = base;
  const www = new URL(origin);
  if (!www.hostname.startsWith('www.')) www.hostname = 'www.' + www.hostname;
  const sitemapUrl = new URL('/sitemap.xml', base).href;

  // Every worker reserves a start immediately before fetch. A 429 changes the
  // shared deadline, including for workers already waiting for their turn.
  let nextStart = 0;
  let nextBlogStart = 0;
  let retryAt = 0;
  let stopForCooldown = false;
  let throttledResponses = 0;
  const waitForStart = async (url) => {
    const pathname = new URL(url).pathname;
    const blog = pathname === '/blog' || pathname.startsWith('/blog/');
    for (;;) {
      if (stopForCooldown) throw new Error('audit stopped for Retry-After');
      const now = Date.now();
      const wait = Math.max(nextStart, blog ? nextBlogStart : 0, retryAt) - now;
      if (wait <= 0) {
        nextStart = now + 200;
        if (blog) nextBlogStart = now + 1000;
        return;
      }
      await delay(wait);
    }
  };

  const recordThrottle = (response) => {
    throttledResponses++;
    const header = response.headers.get('retry-after')?.trim() ?? '';
    const now = Date.now();
    const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;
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
    if (stopForCooldown) process.exitCode = 2;
    else if (retryAt > Date.now()) await delay(retryAt - Date.now());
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
