#!/usr/bin/env node

import { setTimeout as delay } from 'node:timers/promises';

const args = process.argv.slice(2);

const getArgValue = (flag, fallback) => {
  const index = args.indexOf(flag);
  if (index === -1) {
    return fallback;
  }
  return args[index + 1] ?? fallback;
};

const BASE_URL = getArgValue('--base-url', 'https://persiantoolbox.ir');
const LIMIT = Number(getArgValue('--limit', '60'));
const CONCURRENCY = Number(getArgValue('--concurrency', '6'));
const TIMEOUT_MS = Number(getArgValue('--timeout-ms', '20000'));
const FULL_SCAN = args.includes('--full');

const canonicalizeUrl = (value) => {
  try {
    const url = new URL(value);
    if (url.pathname !== '/' && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.slice(0, -1);
    }
    url.hash = '';
    return url.toString();
  } catch {
    return value;
  }
};

const parseSitemapLocs = (xml) => {
  const matches = xml.match(/<loc>([^<]+)<\/loc>/gi) ?? [];
  return matches.map((match) => match.replace(/<\/?loc>/gi, '').trim()).filter(Boolean);
};

const parseRobotsDisallows = (content) =>
  content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^disallow:/i.test(line))
    .map((line) => line.replace(/^disallow:\s*/i, '').trim())
    .filter(Boolean);

const isBlockedByRobots = (url, disallows) => {
  const target = new URL(url);
  const pathWithSearch = `${target.pathname}${target.search}`;
  return disallows.some((rule) => {
    if (rule === '/') {
      return true;
    }
    if (rule.endsWith('?')) {
      return pathWithSearch.startsWith(rule);
    }
    return target.pathname.startsWith(rule);
  });
};

const extractCanonical = (html) => {
  const match = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["'][^>]*>/i);
  return match?.[1]?.trim() ?? '';
};

const hasNoindex = (html, xRobotsHeader) => {
  const robotsMeta = [
    ...html.matchAll(
      /<meta[^>]+name=["'](?:robots|googlebot)["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
    ),
  ]
    .map((match) => match[1]?.toLowerCase() ?? '')
    .join(',');

  const xRobots = (xRobotsHeader ?? '').toLowerCase();
  return robotsMeta.includes('noindex') || xRobots.includes('noindex');
};

// Every worker reserves a start immediately before fetch. A 429 changes the
// shared deadline, including for workers already waiting for their turn.
let nextStart = 0;
let nextBlogStart = 0;
let retryAt = 0;
let stopForCooldown = false;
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

const fetchText = async (url) => {
  for (let attempt = 0; ; attempt++) {
    await waitForStart(url);
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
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

const auditUrl = async (url, disallows) => {
  const issues = [];

  if (isBlockedByRobots(url, disallows)) {
    issues.push('robots-blocked');
  }

  let response;
  let text;
  try {
    const result = await fetchText(url);
    response = result.response;
    text = result.text;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    issues.push(`request-failed:${message}`);
    return { url, issues };
  }

  if (response.status >= 300 && response.status < 400) {
    issues.push(`redirect:${response.status}`);
  } else if (response.status !== 200) {
    issues.push(`status:${response.status}`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) {
    issues.push(`content-type:${contentType || 'unknown'}`);
  }

  if (hasNoindex(text, response.headers.get('x-robots-tag'))) {
    issues.push('noindex');
  }

  const canonical = extractCanonical(text);
  if (!canonical) {
    issues.push('canonical-missing');
  } else if (canonicalizeUrl(canonical) !== canonicalizeUrl(url)) {
    issues.push(`canonical-mismatch:${canonical}`);
  }

  return {
    url,
    issues,
  };
};

const runQueue = async (items, worker, concurrency) => {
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

const run = async () => {
  const base = new URL(BASE_URL);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password)
    throw new Error('invalid audit origin');
  const robotsUrl = new URL('/robots.txt', BASE_URL).toString();
  const sitemapUrl = new URL('/sitemap.xml', BASE_URL).toString();

  if (
    ![CONCURRENCY, TIMEOUT_MS, ...(FULL_SCAN ? [] : [LIMIT])].every(
      (value) => Number.isSafeInteger(value) && value > 0,
    )
  ) {
    throw new Error('invalid audit options');
  }
  const robotsText = await auditInput(robotsUrl);
  const sitemapText = await auditInput(sitemapUrl);

  const disallows = parseRobotsDisallows(robotsText);
  const sitemapLocs = parseSitemapLocs(sitemapText);
  if (!sitemapLocs.length) throw new Error('sitemap has no URLs');
  const origin = base.origin;
  for (const loc of sitemapLocs) {
    const target = new URL(loc);
    if (target.origin !== origin || target.username || target.password) {
      throw new Error('sitemap entry outside the audit origin');
    }
  }
  const selectedUrls = FULL_SCAN ? sitemapLocs : sitemapLocs.slice(0, LIMIT);

  console.log(`[audit] base=${origin}`);
  console.log(
    `[audit] sitemap_urls=${sitemapLocs.length} scanned=${selectedUrls.length} timeout_ms=${TIMEOUT_MS}`,
  );

  const results = await runQueue(selectedUrls, (url) => auditUrl(url, disallows), CONCURRENCY);
  const failures = results.filter((result) => result.issues.length > 0);

  if (failures.length === 0) {
    console.log('[audit] sitemap indexability passed');
    return;
  }

  console.log(`[audit] issues=${failures.length}`);
  failures.slice(0, 50).forEach((failure) => {
    console.log(`- ${failure.url}`);
    failure.issues.forEach((issue) => {
      console.log(`  • ${issue}`);
    });
  });

  if (failures.length > 50) {
    console.log(`[audit] ${failures.length - 50} more URLs omitted`);
  }

  process.exitCode = 1;
};

try {
  await run();
} catch (error) {
  console.error('[audit] failed', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (stopForCooldown) process.exitCode = 2;
  else if (retryAt > Date.now()) await delay(retryAt - Date.now());
}
