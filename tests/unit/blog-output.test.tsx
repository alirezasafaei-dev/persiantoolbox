import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import BlogPostSchema from '@/components/seo/BlogPostSchema';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { getAllPostSlugs, getPostBySlug } from '@/lib/blog';
import { blogPostPath, isBlogSlug } from '@/lib/blog-path';
import { attribute, elementText, htmlElements } from '@/lib/seo-markup';
import { renderBlogMarkdown } from '@/lib/blog-markdown';

describe('public blog output', () => {
  it('limits paths to the same single slug segment as the editor', () => {
    const slugs = getAllPostSlugs();
    expect(slugs.length).toBeGreaterThan(100);
    for (const slug of slugs) {
      expect(blogPostPath(slug)).toBe(`/blog/${slug}`);
    }
    for (const slug of [
      '',
      '..',
      'parent/child',
      'part?query',
      'part#id',
      'a%2Fb',
      'a\\b',
      'x\n',
    ]) {
      expect(isBlogSlug(slug)).toBe(false);
      expect(blogPostPath(slug)).toBe('/blog');
      expect(() => getPostBySlug(slug)).toThrow('Invalid blog slug');
    }
    expect(isBlogSlug(['entry'])).toBe(false);
  });

  it('keeps JSON-LD data intact even with literal markup in a title', () => {
    const title = 'کاربرد </script> و <em>در متن</em>';
    const outputs = [
      renderToStaticMarkup(
        <BlogPostSchema
          title={title}
          description="نمونه"
          date="2026-06-24"
          author="تیم"
          slug="article"
        />,
      ),
      renderToStaticMarkup(<BreadcrumbSchema items={[{ name: title }]} />),
    ];
    for (const html of outputs) {
      const scripts = htmlElements(html, ['script']);
      expect(scripts).toHaveLength(1);
      expect(htmlElements(html, ['em'])).toHaveLength(0);
      const script = scripts[0];
      if (!script) throw new Error('Missing schema');
      expect(JSON.stringify(JSON.parse(elementText(script)))).toContain(title);
    }
  });

  it('keeps local links, GFM tables and highlighted code with no raw HTML or unsafe link scheme', () => {
    const html = renderBlogMarkdown(
      [
        '# مثال',
        '[داخلی](/tools) و [نامعتبر](javascript:void(0))',
        '<iframe title="not markdown"></iframe>',
        '| نام | عدد |\n| --- | --- |\n| الف | ۱ |',
        '~~~js\nconst answer = 42;\n~~~',
      ].join('\n\n'),
    );
    expect(html).toContain('href="/tools"');
    expect(html).toContain('<table>');
    expect(html).toContain('hljs');
    expect(html).not.toContain('<iframe');
    expect(htmlElements(html, ['a']).map((link) => attribute(link, 'href'))).toEqual([
      '/tools',
      undefined,
    ]);
  });
});
