import { describe, it, expect } from 'vitest';
import { analyzeSitemapXml, analyzeRobotsTxt } from '@/lib/seo-utils';

const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const one = 'https://example.org/a';
const set = (body: string) => `<urlset xmlns="${ns}">${body}</urlset>`;
const row = (url: string, last?: string) =>
  `<url><loc>${url}</loc>${last === undefined ? '' : `<lastmod>${last}</lastmod>`}</url>`;

describe('XML syntax and sitemap structure are separate observations', () => {
  it('counts parent records including missing and duplicate locations, with one-based diagnostics', () => {
    const r = analyzeSitemapXml(set(`${row(one, '2026-99-99')}<url/>${row(one)}${row('/r')}`));
    expect(r).toMatchObject({
      isValidXml: true,
      isValidSitemap: false,
      urlCount: 4,
      locs: [one, one, '/r'],
      duplicates: [one],
      invalidLocs: ['/r'],
      badLastmod: ['2026-99-99'],
    });
    expect(r.rows.map((x) => x.issues.length > 0)).toEqual([true, true, true, true]);
    expect(r.rows[1]).toMatchObject({ number: 2, locs: [] });
    expect(r.rows[1]?.issues.join(' ')).toContain('loc');
    expect(r.rows[2]?.issues.join(' ')).toContain('تکرار');
  });
  it.each([
    '<other><loc>https://example.org</loc></other>',
    '<urlset><url><loc>https://example.org</loc></url></urlset>',
    set(''),
    set('<url><extra><loc>https://example.org</loc></extra></url>'),
    set('<url><loc>https://example.org</loc><loc>https://example.org/2</loc></url>'),
    set('<url><loc xmlns="urn:other">https://example.org</loc></url>'),
    set('<url><loc><b>https://example.org</b></loc></url>'),
    set(
      '<url><loc>https://example.org</loc><lastmod>2026-12-01</lastmod><lastmod>2026-12-02</lastmod></url>',
    ),
  ])('does not bless well-formed nonconforming input %s', (xml) => {
    expect(analyzeSitemapXml(xml)).toMatchObject({ isValidXml: true, isValidSitemap: false });
  });
  it('separates malformed markup, ordinary text, and a valid sitemap index', () => {
    for (const input of [one, '<urlset><url></urlset>', ''])
      expect(analyzeSitemapXml(input)).toMatchObject({ isValidXml: false, isValidSitemap: false });
    expect(
      analyzeSitemapXml(
        `<s:sitemapindex xmlns:s="${
          ns
        }"><s:sitemap><s:loc>https://example.org/map.xml</s:loc></s:sitemap></s:sitemapindex>`,
      ),
    ).toMatchObject({ isValidXml: true, isValidSitemap: true, kind: 'sitemapindex', urlCount: 1 });
  });
  it('ignores extension image locations in a valid namespaced record', () => {
    const xml = set(
      `<url><loc>${
        one
      }</loc><i:image xmlns:i="http://www.google.com/schemas/sitemap-image/1.1"><i:loc>https://image.example.org/sample.jpg</i:loc></i:image></url>`,
    );
    expect(analyzeSitemapXml(xml)).toMatchObject({
      locs: [one],
      isValidSitemap: true,
      urlCount: 1,
    });
  });
  it.each(['2024-02-29', '2026-12-30T12:23Z', '2026-12-30T12:23:48.2+03:30'])(
    'accepts calendar-valid W3C values %s',
    (date) => {
      expect(analyzeSitemapXml(set(row(one, date)))).toMatchObject({
        isValidSitemap: true,
        badLastmod: [],
      });
    },
  );
  it.each([
    '',
    '2026-02-29',
    '2026-04-31',
    '2026-05-01abc',
    '2026-12-30T25:00Z',
    '2026-12-30T12:00:61Z',
    '2026-12-30T12:23:00',
    '2026-12-30T12:23:00+29:30',
  ])('rejects invalid date or time %s', (date) => {
    expect(analyzeSitemapXml(set(row(one, date)))).toMatchObject({
      isValidXml: true,
      isValidSitemap: false,
      badLastmod: [date],
    });
  });
  it.each([
    'https://',
    'https://bad host/a',
    'ftp://example.org/a',
    'https://example.org/a b',
    'relative',
  ])('checks actual URL syntax for %s', (url) => {
    expect(analyzeSitemapXml(set(row(url)))).toMatchObject({
      isValidSitemap: false,
      invalidLocs: [url],
    });
  });
});

describe('avoid false positives on incomplete instructions', () => {
  it('does not claim access for a malformed rule in the chosen group', () => {
    const input = 'User-agent: *\nDisallow: secret\nUser-agent: NewsBot\nDisallow: /archive';
    expect(analyzeRobotsTxt(input, '/secret').decision).toBe('unknown');
    expect(analyzeRobotsTxt(input, '/archive', 'NewsBot').decision).toBe('disallow');
  });
  it('rejects unsupported sitemap children in the base namespace and reports extra malformed fields', () => {
    for (const xml of [
      set(`<url><loc>${one}</loc><priority>8</priority></url>`),
      set(`<url><loc>${one}</loc><changefreq>today</changefreq></url>`),
      set(`<url><loc>${one}</loc><priority>0.5</priority><priority>0.1</priority></url>`),
      set(`<url><lastmod>2024-01-02</lastmod><loc>${one}</loc></url>`),
      set(`<url><loc>${one}</loc><x xmlns="">unexpected</x></url>`),
    ])
      expect(analyzeSitemapXml(xml)).toMatchObject({ isValidXml: true, isValidSitemap: false });
    expect(
      analyzeSitemapXml(
        set(`<url><loc>${one}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`),
      ).isValidSitemap,
    ).toBe(true);
  });
});

describe('robots groups and path decisions', () => {
  const text =
    'User-agent: *\r\nDisallow: / # except for the following paths\nAllow: /public\nDisallow: /public/closed\nSitemap: /sitemap.xml\nSitemap: invalid\nSitemap: https://example.org/s.xml';
  it('identifies exceptions without claiming an unconditional block', () => {
    const r = analyzeRobotsTxt(text, '/public');
    expect(r.issues.join(' ')).not.toContain('کل سایت');
    expect(r.invalidSitemaps).toEqual(['/sitemap.xml', 'invalid']);
    expect(r.decision).toBe('allow');
    expect(analyzeRobotsTxt(text, '/public/closed/b').decision).toBe('disallow');
    expect(analyzeRobotsTxt(text, '/private').decision).toBe('disallow');
    expect(analyzeRobotsTxt(text, '/PUBLIC').decision).toBe('disallow');
  });
  it('applies all matching groups and ignores unrelated agents', () => {
    const body =
      'User-agent: *\nDisallow: /\nUser-agent: ExampleBot\nUser-agent: Extra\nDisallow: /news\nUser-agent: examplebot\nAllow: /news/free\nUser-agent: Other\nDisallow: /news/free';
    expect(analyzeRobotsTxt(body, '/news/free', 'ExampleBot').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/news', 'ExampleBot').decision).toBe('disallow');
    expect(analyzeRobotsTxt(body, '/other', 'examplebot').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/news/free', 'Extra').decision).toBe('disallow');
    expect(analyzeRobotsTxt(body, '/other', 'unknown').decision).toBe('disallow');
  });
  it('keeps literal matching, the end anchor, empty rules and allow on ties', () => {
    const body =
      'User-agent: *\nDisallow:\nDisallow: /*.pdf$\nAllow: /public/*.pdf$\nDisallow: /same\nAllow: /same\nDisallow: /a.b\nDisallow: /تست';
    expect(analyzeRobotsTxt(body, '/docs/a.pdf').decision).toBe('disallow');
    expect(analyzeRobotsTxt(body, '/docs/a.pdf?x=1').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/public/a.pdf').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/same').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/axb').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, `/${encodeURIComponent('تست')}`).decision).toBe('disallow');
  });
  it('does not make a path claim for a missing group, invalid path or no probe', () => {
    expect(analyzeRobotsTxt('Disallow: /', '/secret').decision).toBe('unknown');
    expect(analyzeRobotsTxt(text, 'public').decision).toBe('unknown');
    expect(analyzeRobotsTxt(text).decision).toBe('unknown');
  });
});
describe('boundary cases for sitemap and robots formats', () => {
  it('reports a location at the protocol length limit without truncating it', () => {
    const long = one.padEnd(2048, 'x');
    expect(analyzeSitemapXml(set(row(long)))).toMatchObject({
      isValidSitemap: false,
      invalidLocs: [long],
    });
    expect(analyzeSitemapXml(set(row(long.slice(0, -1))))).toMatchObject({ isValidSitemap: true });
  });
  it('matches percent-encoded unreserved characters without merging escaped path separators', () => {
    const body = 'User-agent: *\nDisallow: /page\nDisallow: /a/b\nDisallow: /test%2A';
    expect(analyzeRobotsTxt(body, '/%70age').decision).toBe('disallow');
    expect(analyzeRobotsTxt(body, '/a%2Fb').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/test123').decision).toBe('allow');
    expect(analyzeRobotsTxt(body, '/test%2a').decision).toBe('disallow');
  });
});

describe('protocol diagnostics remain local to the current analysis', () => {
  it('keeps a wrong namespace, empty address, stray text or wrong record type from appearing valid', () => {
    for (const xml of [
      set('<url><loc> </loc></url>'),
      set(`random${row(one)}`),
      set(`${row(one)}<sitemap><loc>${one}</loc></sitemap>`),
      set(row(one)).replace(ns, 'urn:example'),
    ]) {
      expect(analyzeSitemapXml(xml)).toMatchObject({ isValidXml: true, isValidSitemap: false });
    }
    expect(analyzeSitemapXml(set(row(one)))).toMatchObject({
      isValidSitemap: true,
      badLastmod: [],
      invalidLocs: [],
      duplicates: [],
    });
  });
  it('respects both the suffix anchor and a literal Persian path after a wildcard', () => {
    const rules = 'User-agent: *\nDisallow: /private/*/پنهان$\nAllow: /private/باز/پنهان$';
    expect(analyzeRobotsTxt(rules, '/private/path/پنهان').decision).toBe('disallow');
    expect(analyzeRobotsTxt(rules, '/private/باز/پنهان').decision).toBe('allow');
    expect(analyzeRobotsTxt(rules, '/private/path/پنهان/').decision).toBe('allow');
  });
});
