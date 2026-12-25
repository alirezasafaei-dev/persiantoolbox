import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAllPosts, getPostBySlug } from '@/lib/blog';
import { generateMetadata } from '@/app/(blog-articles)/blog/[slug]/page';
import * as markdown from '@/lib/blog-markdown';
import { filterVisibleBlogPosts } from '@/lib/blog-publication';

afterEach(() => vi.restoreAllMocks());

describe('blog server rendering performance', () => {
  it('computes the Tehran publication date once per index scan', () => {
    const date = new Date('2026-12-25T09:00:00Z');
    const formatter = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    const posts = getAllPosts(date);
    expect(posts.length).toBeGreaterThan(100);
    expect(posts.every((post) => post.published && post.date <= '2026-12-25')).toBe(true);
    expect(formatter).toHaveBeenCalledTimes(1);
  });

  it('preserves scheduling, invalid-date and draft rules at Tehran midnight', () => {
    const posts = [
      { published: true, date: '2026-12-25', slug: 'today' },
      { published: true, date: '2026-12-26', slug: 'tomorrow' },
      { published: true, date: '2026-02-30', slug: 'invalid' },
      { published: false, date: '2026-12-25', slug: 'draft' },
    ];
    expect(
      filterVisibleBlogPosts(posts, new Date('2026-12-25T20:29:59Z')).map((p) => p.slug),
    ).toEqual(['today']);
    expect(
      filterVisibleBlogPosts(posts, new Date('2026-12-25T20:30:00Z')).map((p) => p.slug),
    ).toEqual(['today', 'tomorrow']);
  });
  it('generates accurate article metadata without rendering Markdown', async () => {
    const slug = 'salary-increase-1406';
    const article = getPostBySlug(slug);
    const render = vi.spyOn(markdown, 'renderBlogMarkdown');
    const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(metadata.title).toContain(article.title);
    expect(metadata.description).toBe(article.description);
    expect(metadata.alternates?.canonical).toContain(`/blog/${slug}`);
    expect(metadata.openGraph).toMatchObject({
      publishedTime: article.date,
      authors: [article.author],
    });
    expect(render).not.toHaveBeenCalled();
  });
});
