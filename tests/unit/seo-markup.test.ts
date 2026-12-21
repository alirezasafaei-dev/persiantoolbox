import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeIndexability,
  analyzeSitemapXml,
  extractAndClassifyLinks,
  extractCanonicalFromHtml,
  extractOgTags,
  parseHeadingsFromHtml,
} from '@/lib/seo-utils';

afterEach(() => vi.unstubAllGlobals());

describe('paste-only SEO analysis', () => {
  it('extracts inert local data without a browser document or a request', () => {
    const browserParser = vi.fn(() => {
      throw new Error('browser parsing is forbidden');
    });
    const request = vi.fn();
    vi.stubGlobal('DOMParser', browserParser);
    vi.stubGlobal('fetch', request);
    const html = [
      '<link rel="alternate CANONICAL" href="/one?x=1&amp;y=2">',
      '<meta property="og:title" content="A &amp; B">',
      '<meta name="Twitter:card" content="summary">',
      '<meta name="ROBOTS" content="noindex,nofollow">',
      '<script type="application/json">{"text":"<h2>sample</h2>"}</script>',
      '<template><a href="/hidden">example</a></template>',
      '<h1>ابزار <strong>فارسی</strong></h1>',
      '<a href="/local"><em>سلام</em> &amp; نمونه</a>',
      '<img src="https://example.invalid/never-load">',
    ].join('');
    expect(parseHeadingsFromHtml(html)).toEqual([{ tag: 'H1', text: 'ابزار فارسی' }]);
    expect(extractCanonicalFromHtml(html)).toEqual(['/one?x=1&y=2']);
    expect(extractOgTags(html).map((item) => item.content)).toEqual(['A & B', 'summary']);
    expect(analyzeIndexability(html)).toMatchObject({ hasNoindex: true, hasNofollow: true });
    expect(extractAndClassifyLinks(html)).toEqual([
      { href: '/local', type: 'internal', text: 'سلام & نمونه' },
    ]);
    expect(browserParser).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it('reads sitemap entities, CDATA and dates while preserving XML errors', () => {
    const browserParser = vi.fn(() => {
      throw new Error('browser parsing is forbidden');
    });
    vi.stubGlobal('DOMParser', browserParser);
    const xml =
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      '<url><loc>https://example.org/?a=1&amp;b=2</loc><lastmod>bad</lastmod></url>' +
      '<url><loc><![CDATA[https://example.org/?a=1&b=2]]></loc><lastmod>2026-05-07</lastmod></url></urlset>';
    const report = analyzeSitemapXml(xml);
    expect(report.isValidXml).toBe(true);
    expect(report.duplicates).toEqual(['https://example.org/?a=1&b=2']);
    expect(report.badLastmod).toEqual(['bad']);
    expect(analyzeSitemapXml('<urlset><url></urlset>').isValidXml).toBe(false);
    expect(
      analyzeSitemapXml('<?xml><urlset><url><loc>/recover</loc></url></urlset>'),
    ).toMatchObject({
      isValidXml: false,
      invalidLocs: ['/recover'],
    });
    expect(analyzeSitemapXml('<urlset><!-- <loc>/hidden</loc> --></urlset>').urlCount).toBe(0);
    expect(browserParser).not.toHaveBeenCalled();
  });
});
