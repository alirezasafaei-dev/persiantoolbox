import { execFile } from 'node:child_process';
import { createServer, type ServerResponse } from 'node:http';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const run = promisify(execFile);
const canonical = (url: string) =>
  `<html><head><link rel="canonical" href="${url}"></head><body>sample</body></html>`;

async function fixture(
  paths: string[],
  handler: (path: string, res: ServerResponse, url: string) => void,
  options: { sitemapStatus?: number; robotsStatus?: number; absolute?: boolean } = {},
) {
  const events: { name: string; time: number }[] = [];
  let base = '';
  const server = createServer((req, res) => {
    const path = req.url ?? '';
    if (path === '/robots.txt') {
      res.statusCode = options.robotsStatus ?? 200;
      res.end('User-agent: *\nDisallow: /blocked');
      return;
    }
    if (path === '/sitemap.xml') {
      res.statusCode = options.sitemapStatus ?? 200;
      res.end(
        `<urlset>${paths
          .map((p) => `<url><loc>${options.absolute ? '' : base}${p}</loc></url>`)
          .join('')}</urlset>`,
      );
      return;
    }
    events.push({ name: path, time: performance.now() });
    res.setHeader('content-type', 'text/html');
    handler(path, res, base + path);
  });
  await new Promise<void>((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', ready);
  });
  try {
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('test server not ready');
    base = `http://127.0.0.1:${addr.port}`;
    const script = 'scripts/quality/audit-sitemap-indexability.mjs';
    const result = await run(
      process.execPath,
      [script, '--base-url', base, '--full', '--concurrency', '6'],
      { timeout: 14000 },
    ).then(
      ({ stdout, stderr }) => ({ code: 0, log: stdout + stderr }),
      (e) => ({ code: e.code, log: String(e.stdout) + String(e.stderr) }),
    );
    return { ...result, events };
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
}

it('paces every blog navigation, honors a throttled response and retains all successful checks', async () => {
  const paths = ['/blog', '/blog/new', '/blog/tag/news', '/blog/topic/more', '/tools', '/loan'];
  let retried = false;
  const { events, code, log } = await fixture(paths, (path, res, url) => {
    if (path === '/blog/new' && !retried) {
      retried = true;
      res.writeHead(429, { 'retry-after': '1' });
      res.end('busy');
      return;
    }
    res.end(canonical(url));
  });
  const blog = events.filter((e) => e.name.startsWith('/blog'));
  expect(blogsApart(blog)).toBe(true);
  expect(events.map((e) => e.name).sort()).toEqual([...paths, '/blog/new'].sort());
  expect(log).toContain('429');
  expect(log).toContain('scanned=6');
  expect(code).toBe(0);
}, 18000);

function blogsApart(rows: { time: number }[]) {
  return (
    rows.length > 1 && rows.slice(1).every((item, i) => item.time - (rows[i]?.time ?? NaN) >= 940)
  );
}

it('keeps bounded refusal and all existing indexability failures visible', async () => {
  const { events, code, log } = await fixture(
    ['/blog/busy', '/blocked', '/wrong', '/redirect', '/gone'],
    (path, res, url) => {
      if (path === '/blog/busy') {
        res.writeHead(429, { 'retry-after': '1' });
        res.end('busy');
        return;
      }
      if (path === '/blocked') res.setHeader('x-robots-tag', 'noindex');
      if (path === '/redirect') {
        res.writeHead(301, { location: '/gone' });
        res.end('Moved');
        return;
      }
      if (path === '/gone') {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Gone');
        return;
      }
      res.end(canonical(path === '/wrong' ? `${url}-different` : url));
    },
  );
  expect(code).toBe(1);
  const retry = events.filter((e) => e.name === '/blog/busy');
  expect(retry).toHaveLength(2);
  expect(blogsApart(retry)).toBe(true);
  expect(events.filter((e) => e.name === '/gone')).toHaveLength(1);
  for (const marker of [
    'issues=5',
    'status:429',
    'status:404',
    'canonical-missing',
    'canonical-mismatch',
    'redirect:301',
    'robots-blocked',
    'noindex',
    'content-type:text/plain',
  ])
    expect(log).toContain(marker);
}, 18000);

it('treats a missing sitemap as a failed audit', async () => {
  const sample = await fixture([], () => {
    throw new Error('Unexpected request');
  });
  expect(sample.events).toHaveLength(0);
  expect(sample.code).toBe(1);
  expect(sample.log).not.toContain('indexability passed');
});

it.each([{ sitemapStatus: 503 }, { robotsStatus: 500 }, { sitemapStatus: 302 }])(
  'requires usable audit inputs before requesting pages (%j)',
  async (options) => {
    const sample = await fixture(['/tools'], (_, res, url) => res.end(canonical(url)), options);
    expect(sample.events).toHaveLength(0);
    expect(sample.code).toBe(1);
    expect(sample.log).not.toContain('indexability passed');
  },
);

it('does not follow a sitemap entry outside the checked origin', async () => {
  const foreign = createServer((_req, res) => {
    hits++;
    res.end('foreign');
  });
  let hits = 0;
  await new Promise<void>((ready) => foreign.listen(0, '127.0.0.1', ready));
  try {
    const addr = foreign.address();
    if (!addr || typeof addr === 'string') throw new Error('test server not ready');
    const sample = await fixture(
      [`http://127.0.0.1:${addr.port}/unrelated`],
      (_, res) => res.end('local'),
      { absolute: true },
    );
    expect(hits).toBe(0);
    expect(sample.code).toBe(1);
    expect(sample.log).toContain('outside the audit origin');
  } finally {
    await new Promise<void>((resolve) => {
      foreign.close(() => resolve());
      foreign.closeAllConnections();
    });
  }
});

it('pauses other queued URLs on a date-form retry and preserves the audit failure after throttling', async () => {
  let throttled = 0;
  let deadline = 0;
  const { events, code, log } = await fixture(
    ['/tools', '/loan', '/salary', '/interest'],
    (path, res, url) => {
      if (path === '/tools' && throttled++ === 0) {
        const when = new Date(Date.now() + 2200).toUTCString();
        deadline = performance.now() + Date.parse(when) - Date.now();
        res.writeHead(429, { 'retry-after': when });
        res.end('busy');
        return;
      }
      res.end(canonical(path === '/tools' ? `${url}-different` : url));
    },
  );
  expect(events).toHaveLength(5);
  expect(events[0]?.name).toBe('/tools');
  for (const event of events.slice(1)) expect(event.time).toBeGreaterThanOrEqual(deadline - 50);
  expect(code).toBe(1);
  expect(log).toContain('canonical-mismatch');
  expect(log).toContain('429');
}, 18000);

it('fails closed without a second request if the provider asks for a long cooldown', async () => {
  const { events, code, log } = await fixture(
    ['/blog/busy', '/blog/new', '/tools'],
    (_path, res) => {
      res.writeHead(429, { 'retry-after': '1800' });
      res.end('busy');
    },
  );
  expect(events).toHaveLength(1);
  expect(code).toBe(2);
  expect(log).toContain('429');
  expect(log).toContain('Retry-After');
  expect(log).not.toContain('indexability passed');
}, 18000);

it('observes the final cooldown before returning a failed audit to the workflow', async () => {
  const { events, code, log } = await fixture(['/blog/final'], (_path, res) => {
    res.writeHead(429, { 'retry-after': '1' });
    res.end('busy');
  });
  expect(events).toHaveLength(2);
  expect(code).toBe(1);
  expect(log).toContain('status:429');
  expect(performance.now() - (events[1]?.time ?? NaN)).toBeGreaterThanOrEqual(940);
}, 18000);
