import { describe, it, expect } from 'vitest';
import {
  analyzeIndexability,
  analyzeRedirectChain,
  analyzeCanonical,
  analyzeHeadingStructure,
  analyzeOpenGraph,
  extractAndClassifyLinks,
} from '@/lib/seo-utils';

const site = 'https://example.org/a';
const head = `<link rel="canonical" href="${site}">`;

describe('manual HTTP signals', () => {
  it.each(['404', '۴۰۴', '٤۰۴', ' ۴۰۴ '])(
    'recognizes %s without guessing from a prefix',
    (status) => {
      const report = analyzeIndexability(head, status);
      expect(report.status).toBe('غیرقابل ایندکس');
      expect(report.reasons.join(' ')).toContain('404');
    },
  );
  it.each(['', 'abc', '20', '600', '099', '200abc', '۲۰۰٫۰', '٢٠٠ ok'])(
    'does not assume success for %s',
    (status) => {
      const report = analyzeIndexability(head, status);
      expect(report.status).toBe('نامشخص');
      expect(report.reasons.join(' ')).toContain('HTTP');
    },
  );
  it.each(['۲۰۰', '200', '٢٠٠'])('recognizes a complete success signal for %s', (status) => {
    expect(analyzeIndexability(head, status).status).toBe('قابل ایندکس');
  });
  it.each(['101', '204', '301', '304', '307', '429', '503'])(
    'does not present %s as successful indexing',
    (status) => {
      expect(analyzeIndexability(head, status).status).not.toBe('قابل ایندکس');
    },
  );
  it('distinguishes directives from token substrings and recognizes none', () => {
    expect(analyzeIndexability(head, '200', 'googlebot: noindex, nofollow')).toMatchObject({
      hasNoindex: true,
      hasNofollow: true,
      status: 'غیرقابل ایندکس',
    });
    expect(analyzeIndexability(`${head}<meta name="ROBOTS" content="NONE">`, '200')).toMatchObject({
      hasNoindex: true,
      hasNofollow: true,
    });
    expect(
      analyzeIndexability(`${head}<meta name="robots" content="not-noindex">`, '200').hasNoindex,
    ).toBe(false);
  });
  it('counts redirect transitions and a final response separately', () => {
    const report = analyzeRedirectChain([
      { url: site, status: 301 },
      { url: `${site}/b`, status: 200 },
    ]);
    expect(report).toMatchObject({
      redirectCount: 1,
      finalStatus: 200,
      loop: false,
      complete: true,
    });
    expect(report.hops).toHaveLength(2);
    expect(analyzeRedirectChain([{ url: site, status: 200 }])).toMatchObject({
      redirectCount: 0,
      complete: true,
    });
  });
  it('does not mistake fragment or host spellings for a new URL', () => {
    const report = analyzeRedirectChain([
      { url: site, status: 301 },
      { url: 'https://EXAMPLE.ORG:443/a#again', status: 301 },
    ]);
    expect(report).toMatchObject({ loop: true, complete: false });
    expect(report.recommendations.join(' ')).toContain('حلقه');
    expect(report.recommendations.join(' ')).not.toContain('مناسب');
  });
  it('distinguishes a missing destination, an inconsistent continuation and a final failure', () => {
    expect(analyzeRedirectChain([{ url: site, status: 307 }])).toMatchObject({ complete: false });
    expect(
      analyzeRedirectChain([
        { url: site, status: 200 },
        { url: `${site}?x`, status: 200 },
      ]),
    ).toMatchObject({ complete: false, loop: false });
    expect(
      analyzeRedirectChain([
        { url: site, status: 308 },
        { url: `${site}/`, status: 404 },
      ]),
    ).toMatchObject({ loop: false, redirectCount: 1, hasErrorFinal: true });
    expect(analyzeRedirectChain([{ url: 'bad', status: 200 }])).toMatchObject({ complete: false });
    expect(analyzeRedirectChain([{ url: site, status: 0 }])).toMatchObject({ complete: false });
  });
});

describe('retaining existing input forms while narrowing success claims', () => {
  it('keeps nonstandard declarations in the report without treating an og name as the required property', () => {
    const r = analyzeOpenGraph(
      '<meta name="og:title" content="نمونه"><meta property="twitter:card" content="summary"><meta property="twitter:title" content="نمونه">',
    );
    expect(r.tags).toHaveLength(3);
    expect(r.missingRequired).toContain('og:title');
    expect(r.invalid).toContain('og:title');
    expect(r.hasTwitterTitle).toBe(true);
  });
  it('identifies an anchor by name without reporting a missing href for that anchor', () => {
    expect(extractAndClassifyLinks('<a name="today"></a><a href="#today">اکنون</a>', site)).toEqual(
      [{ href: '#today', type: 'hash', text: 'اکنون' }],
    );
  });
  it('keeps an unscoped restriction distinct from an unrelated crawler directive', () => {
    expect(
      analyzeIndexability(
        head,
        '200',
        'otherbot: noindex, nofollow\nmax-image-preview:large, nofollow',
      ),
    ).toMatchObject({ hasNoindex: false, hasNofollow: true });
  });
  it('reports an empty contact URI even if it only contains a query or extension', () => {
    const links = extractAndClassifyLinks(
      '<a href="tel:--;ext=123">الف</a><a href="mailto:?subject=hello">ب</a>',
      site,
    );
    expect(links.map((i) => !!i.issue)).toEqual([true, true]);
  });
});

describe('signals in pasted HTML', () => {
  it('distinguishes body links from the document head', () => {
    const html = `<html><head></head><body>${head}</body></html>`;
    expect(analyzeCanonical(html, site)).toMatchObject({
      canonicals: [],
      missing: true,
      outsideHead: [site],
    });
    expect(analyzeCanonical(html, site).selfRefMatch).toBeUndefined();
    expect(analyzeIndexability(html, '200').status).not.toBe('قابل ایندکس');
    expect(analyzeCanonical(head, site).selfRefMatch).toBe(true);
  });
  it('does not declare a self match for competing or empty signals', () => {
    const two = `${head}<link rel="canonical" href="${site}/other">`;
    expect(analyzeCanonical(two, site)).toMatchObject({
      canonicals: [site, `${site}/other`],
      multiple: true,
      conflicting: true,
    });
    expect(analyzeCanonical(two, site).selfRefMatch).toBeUndefined();
    expect(analyzeIndexability(two, '200').status).not.toBe('قابل ایندکس');
    expect(analyzeCanonical(head + head, site)).toMatchObject({
      multiple: true,
      conflicting: false,
    });
    expect(analyzeCanonical('<link rel="canonical">', site).missing).toBe(true);
    expect(analyzeCanonical(head, `${site}/`).selfRefMatch).toBe(false);
    expect(analyzeCanonical('<link rel="canonical" href="/a">', site)).toMatchObject({
      isRelative: true,
      selfRefMatch: true,
    });
    expect(
      analyzeCanonical('<link rel="canonical" href="not a URL">', site).selfRefMatch,
    ).toBeUndefined();
  });
  it('counts even empty headings, reports only descending skips and ignores comments', () => {
    const r = analyzeHeadingStructure(
      '<h1>  </h1><!--<h1>x</h1>--><h1>T</h1><h3>Deep</h3><h2>Section</h2><h3>Sub</h3><h1>Main</h1>',
    );
    expect(r.counts).toMatchObject({ H1: 3, H2: 1, H3: 2 });
    expect(r).toMatchObject({ multipleH1: true, emptyHeadings: [1] });
    expect(r.orderIssues).toHaveLength(1);
    expect(r.skippedLevels).toContain('H2');
    expect(analyzeHeadingStructure('<h1> </h1>').emptyHeadings).toEqual([1]);
  });
  it('retains all duplicates including empty fields and explains relative images and unsupported card types', () => {
    const html =
      '<meta property="og:title" content=""><meta property="og:title" content="خواندنی"><meta property="og:image" content="/x.png"><meta name="twitter:card" content="unknown">';
    const r = analyzeOpenGraph(html);
    expect(r.tags).toHaveLength(4);
    expect(r.missingRequired).toEqual(expect.arrayContaining(['og:url', 'og:type', 'og:image']));
    expect(r.duplicates).toContain('og:title');
    expect(r.empty).toContain('og:title');
    expect(r.invalid).toEqual(expect.arrayContaining(['og:image', 'twitter:card']));
  });
  it('allows Open Graph image arrays without requiring an optional description', () => {
    const html = ['title', 'type', 'url', 'image', 'image']
      .map(
        (field, i) =>
          `<meta property="og:${field}" content="${
            ['نمونه', 'website', site, `${site}.png`, `${site}.jpg`][i] ?? ''
          }">`,
      )
      .join('');
    const r = analyzeOpenGraph(html);
    expect(r.missingRequired).toEqual([]);
    expect(r.invalid).toEqual([]);
    expect(r.duplicates).toContain('og:image');
  });
  it('uses the supplied page, local fragments and actual URI targets', () => {
    const html = `<p id="درست"></p>${[
      site,
      '../b',
      '//other.example.org/b',
      `#${encodeURIComponent('درست')}`,
      '#missing',
      'tel:',
      'mailto:',
      'tel:123',
      'mailto:a@example.org',
      `${site}#missing`,
    ]
      .map((h) => `<a href="${h}">عنوان</a>`)
      .join('')}`;
    const r = extractAndClassifyLinks(html, site);
    expect(r.map((x) => x.type)).toEqual([
      'internal',
      'internal',
      'external',
      'hash',
      'hash',
      'tel',
      'mailto',
      'tel',
      'mailto',
      'internal',
    ]);
    expect(r.map((x) => !!x.issue)).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
      false,
      false,
      true,
    ]);
  });
});
describe('local search engine signals and base URL resolution', () => {
  it('evaluates crawler scope in separate X-Robots-Tag lines and respects robots metadata in the body', () => {
    const other = 'X-Robots-Tag: otherbot: noindex, nofollow\nX-Robots-Tag: googlebot: nofollow';
    expect(analyzeIndexability(head, '200', other)).toMatchObject({
      hasNoindex: false,
      hasNofollow: true,
    });
    expect(
      analyzeIndexability(`${head}<body><meta name="robots" content="noindex"></body>`, '200')
        .hasNoindex,
    ).toBe(true);
    expect(analyzeIndexability(head, '200', 'X-Robots-Tag: NONE')).toMatchObject({
      hasNoindex: true,
      hasNofollow: true,
    });
    expect(analyzeIndexability(head, '200', 'max-snippet:50, noindex').hasNoindex).toBe(true);
  });
  it('resolves only the first declared base, without turning the base into the page being compared', () => {
    const bases = `<base href="https://other.example.org/dir/"><base href="${site}">`;
    const canonical = '<link rel="canonical" href="/a">';
    expect(analyzeCanonical(bases + canonical, site)).toMatchObject({
      isRelative: true,
      selfRefMatch: false,
    });
    const links = extractAndClassifyLinks(
      `${bases}<a href="relative">other</a><a href="${site}">this</a>`,
      site,
    );
    expect(links.map((v) => v.type)).toEqual(['external', 'internal']);
  });
  it('distinguishes a missing local target from a fragment on a different document', () => {
    const links = extractAndClassifyLinks(
      '<a name="legacy"></a><a href="#legacy">one</a><a href="/other#next">two</a><a href="#%ZZ">bad</a>',
      site,
    );
    expect(links.find((v) => v.href === '#legacy')?.issue).toBeUndefined();
    expect(links.find((v) => v.href === '/other#next')?.issue).toBeUndefined();
    expect(links.find((v) => v.href === '#%ZZ')?.issue).toBeTruthy();
  });
});

describe('diagnostics stay attached to the current document and its destinations', () => {
  it('distinguishes nofollow from noindex and blocks noindex for either input source', () => {
    expect(
      analyzeIndexability(`${head}<meta name="robots" content="nofollow">`, '200'),
    ).toMatchObject({ hasNoindex: false, hasNofollow: true, status: 'قابل ایندکس' });
    expect(
      analyzeIndexability(`${head}<meta name="googlebot" content="noindex">`, '۲۰۰', 'index'),
    ).toMatchObject({ hasNoindex: true, status: 'غیرقابل ایندکس' });
    expect(
      analyzeIndexability(head, '200', 'X-Robots-Tag: otherbot: noindex\nX-Robots-Tag: noindex')
        .hasNoindex,
    ).toBe(true);
  });
  it('keeps query differences, and a 304 is never a redirect to the next row', () => {
    const hops = analyzeRedirectChain([
      { url: `${site}?p=1`, status: 302 },
      { url: `${site}?p=2`, status: 200 },
    ]);
    expect(hops).toMatchObject({ redirectCount: 1, complete: true, loop: false });
    expect(
      analyzeRedirectChain([
        { url: site, status: 304 },
        { url: `${site}/b`, status: 200 },
      ]),
    ).toMatchObject({ redirectCount: 0, complete: false });
  });
  it('marks body-only OG hints separately from required head values', () => {
    const r = analyzeOpenGraph('<body><meta property="og:title" content="خارج از سرصفحه"></body>');
    expect(r.missingRequired).toContain('og:title');
  });
  it('handles missing, empty, malformed and unsupported links without a request', () => {
    const output = extractAndClassifyLinks(
      '<a>بدون مقصد</a><a href="">خالی</a><a href="https://bad host">ناقص</a><a href="mailto:abc">ایمیل</a><a href="tel:abc">تلفن</a>',
      site,
    );
    expect(output.filter((item) => !!item.href)).toHaveLength(3);
    expect(output.every((item) => !!item.issue)).toBe(true);
  });
});

describe('URL boundaries and document scope', () => {
  it('treats an incomplete protocol or an unsafe scheme as a diagnostic and never as a self match', () => {
    for (const href of [
      'https://',
      'http:example.org',
      'https:///example.org',
      'data:text/plain,hello',
      '/a b',
      '/a%xx',
    ]) {
      const c = analyzeCanonical(`<link rel=canonical href="${href}">`, site);
      expect(c.selfRefMatch).toBeUndefined();
      expect(extractAndClassifyLinks(`<a href="${href}">test</a>`, site)[0]?.issue).toBeTruthy();
    }
  });
  it('ignores links and titles in templates and does not check an external base fragment against this page', () => {
    const source =
      '<base href="https://other.example.org/"><template><h1>x</h1><a href="#broken">a</a></template><a href="#other-page">b</a>';
    const links = extractAndClassifyLinks(source, site);
    expect(links).toHaveLength(1);
    expect(links[0]?.issue).toBeUndefined();
    expect(analyzeHeadingStructure(source).missingH1).toBe(true);
  });
  it('does not turn a blank canonical into a match next to a single real declaration', () => {
    const source = `${head}<link rel="canonical" href="">`;
    expect(analyzeCanonical(source, site).multiple).toBe(true);
    expect(analyzeCanonical(source, site).selfRefMatch).toBeUndefined();
  });
});
