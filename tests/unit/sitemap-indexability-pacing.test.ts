import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const run = promisify(execFile);
const canonical = (url: string) =>
  `<html><head><link rel="canonical" href="${url}"></head><body>sample</body></html>`;

async function fixture(
  paths: string[],
  handler: (path: string, res: ServerResponse, url: string) => void,
  options: {
    sitemapStatus?: number;
    robotsStatus?: number;
    absolute?: boolean;
    signals?: boolean;
  } = {},
) {
  const events: { name: string; time: number }[] = [];
  const report = join(tmpdir(), `pt-signals-${randomUUID()}.json`);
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
    const script = options.signals
      ? 'scripts/quality/audit-gsc-search-signals.mjs'
      : 'scripts/quality/audit-sitemap-indexability.mjs';
    const result = await run(
      process.execPath,
      [
        script,
        '--base-url',
        base,
        '--full',
        '--concurrency',
        '6',
        ...(options.signals ? ['--report', report, '--strict-warnings'] : []),
      ],
      { timeout: 14000 },
    ).then(
      ({ stdout, stderr }) => ({ code: 0, log: stdout + stderr }),
      (e) => ({ code: e.code, log: String(e.stdout) + String(e.stderr) }),
    );
    const output = existsSync(report)
      ? (JSON.parse(readFileSync(report, 'utf8')) as unknown)
      : undefined;
    return { ...result, events, output };
  } finally {
    if (existsSync(report)) unlinkSync(report);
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

it.each([false, true])(
  'does not follow a sitemap entry outside the checked origin (signals %s)',
  async (signals) => {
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
        { absolute: true, signals },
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
  },
);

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

it.each([false, true])(
  'fails closed without a second request if the provider asks for a long cooldown (signals %s)',
  async (signals) => {
    const { events, code, log } = await fixture(
      ['/blog/busy', '/blog/new', '/tools'],
      (_path, res) => {
        res.writeHead(429, { 'retry-after': '1800' });
        res.end('busy');
      },
      { signals },
    );
    expect(events).toHaveLength(1);
    expect(code).toBe(2);
    expect(log).toContain('429');
    expect(log).toContain('Retry-After');
    expect(log).not.toContain('indexability passed');
  },
  18000,
);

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

it('preserves ordered full coverage and reports recovered throttling in the search signals audit', async () => {
  let retried = false;
  const paths = ['/blog', '/blog/news', '/tools', '/loan'];
  const { events, code, log, output } = await fixture(
    paths,
    (path, res, url) => {
      if (path === '/blog' && !retried) {
        retried = true;
        res.writeHead(429, { 'retry-after': '1' });
        res.end('busy');
        return;
      }
      res.end(canonical(url));
    },
    { signals: true },
  );
  expect(events.map((e) => e.name).sort()).toEqual([...paths, '/blog'].sort());
  expect(blogsApart(events.filter((e) => e.name.startsWith('/blog')))).toBe(true);
  for (const event of events.slice(1))
    expect(event.time - (events[0]?.time ?? NaN)).toBeGreaterThanOrEqual(940);
  expect(log).toContain('429');
  expect(log).toContain('scanned=4');
  expect(code).toBe(0);
  expect(output).toMatchObject({
    summary: {
      sitemapUrls: 4,
      scannedPages: 4,
      pageIssueCount: 0,
      pageWarningCount: 0,
      throttledResponses: 1,
    },
    pages: paths.map((path) => ({
      url: expect.stringContaining(path),
      status: 200,
      issues: [],
      warnings: [],
    })),
  });
}, 18000);

it('retains the strict Dataset, canonical, redirect and status checks on the signals queue', async () => {
  const { events, code, log, output } = await fixture(
    ['/blog/busy', '/redirect', '/wrong', '/schema', '/creator'],
    (path, res, url) => {
      if (path === '/blog/busy') {
        res.writeHead(429, { 'retry-after': '1' });
        res.end('busy');
        return;
      }
      if (path === '/redirect') {
        res.writeHead(301, { location: '/wrong' });
        res.end('Moved');
        return;
      }
      const datasets: Record<string, object> = {
        '/schema': { '@type': 'Dataset' },
        '/creator': { '@type': 'Dataset', name: 'sample', description: 'dataset' },
      };
      const node = datasets[path];
      const script = node
        ? `<script type="application/ld+json">${JSON.stringify(node)}</script>`
        : '';
      res.end(canonical(path === '/wrong' ? `${url}-different` : url).replace('sample', script));
    },
    { signals: true },
  );
  expect(code).toBe(1);
  expect(events.filter((e) => e.name === '/blog/busy')).toHaveLength(2);
  expect(events.filter((e) => e.name === '/wrong')).toHaveLength(1);
  expect(output).toMatchObject({
    summary: {
      scannedPages: 5,
      datasetNodes: 2,
      pageIssueCount: 4,
      pageWarningCount: 2,
      throttledResponses: 2,
    },
  });
  for (const label of [
    'canonical-mismatch',
    'status:429',
    'redirect:301',
    'dataset-name-missing',
    'dataset-description-missing',
    'dataset-creator-missing',
  ])
    expect(log).toContain(label);
}, 18000);

it('does not allow a missing signals sitemap to look like a successful empty audit', async () => {
  const { code, log, events } = await fixture(
    [],
    () => {
      throw new Error('unexpected request');
    },
    { signals: true },
  );
  expect(events).toHaveLength(0);
  expect(code).toBe(1);
  expect(log).toContain('sitemap has no URLs');
});

it.each([false, true])(
  'keeps queued starts in sitemap order while earlier responses are still in flight (signals %s)',
  async (signals) => {
    const paths = ['/blog', '/blog/next', '/tools', '/loan'];
    let secondStarted = false;
    let finishFirst: (() => void) | undefined;
    const { code, events } = await fixture(
      paths,
      (path, res, url) => {
        if (path === '/blog' && !secondStarted) {
          // The next request must be able to start before the first response ends.
          finishFirst = () => res.end(canonical(url));
          return;
        }
        if (path === '/blog/next') {
          secondStarted = true;
          finishFirst?.();
        }
        res.end(canonical(url));
      },
      { signals },
    );
    expect(events.map((event) => event.name)).toEqual(paths);
    expect(blogsApart(events.slice(0, 2))).toBe(true);
    expect(code).toBe(0);
  },
  18000,
);

it('uses the response date to avoid cutting a cooldown short when the client clock is ahead', async () => {
  let attempts = 0;
  const { events, code } = await fixture(['/tools'], (_path, res, url) => {
    if (attempts++ === 0) {
      const serverNow = Date.now() - 17000;
      res.writeHead(429, {
        date: new Date(serverNow).toUTCString(),
        'retry-after': new Date(serverNow + 2000).toUTCString(),
      });
      res.end('busy');
      return;
    }
    res.end(canonical(url));
  });
  expect(events.map((event) => event.name)).toEqual(['/tools', '/tools']);
  expect((events[1]?.time ?? NaN) - (events[0]?.time ?? NaN)).toBeGreaterThanOrEqual(1940);
  expect(code).toBe(0);
}, 18000);

it('stops all queued starts when a date-form cooldown exceeds the wait budget on the server clock', async () => {
  const { events, code, log } = await fixture(['/tools', '/loan', '/salary'], (_path, res) => {
    const serverNow = Date.now() - 90000;
    res.writeHead(429, {
      date: new Date(serverNow).toUTCString(),
      'retry-after': new Date(serverNow + 71000).toUTCString(),
    });
    res.end('busy');
  });
  expect(events.map((event) => event.name)).toEqual(['/tools']);
  expect(code).toBe(2);
  expect(log).toContain('Retry-After');
  expect(log).not.toContain('indexability passed');
}, 18000);
