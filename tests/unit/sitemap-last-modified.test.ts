import { afterEach, describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';

const originalBuildDate = process.env['NEXT_PUBLIC_BUILD_DATE'];

afterEach(() => {
  if (originalBuildDate === undefined) {
    delete process.env['NEXT_PUBLIC_BUILD_DATE'];
  } else {
    process.env['NEXT_PUBLIC_BUILD_DATE'] = originalBuildDate;
  }
});

describe('sitemap lastModified integrity', () => {
  it('does not stamp static routes with the build date', async () => {
    process.env['NEXT_PUBLIC_BUILD_DATE'] = '2099-12-31';
    const entries = await sitemap();
    const staticEntry = entries.find((entry) => entry.url.endsWith('/about'));
    const homeEntry = entries.find((entry) => entry.url.endsWith('/'));

    expect(staticEntry).toBeDefined();
    expect(staticEntry).not.toHaveProperty('lastModified');
    expect(homeEntry).toBeDefined();
    expect(homeEntry?.lastModified).toBe('2026-09-13');
    expect(String(homeEntry?.lastModified)).not.toBe('2099-12-31');
  });

  it('preserves maintained tool and blog dates', async () => {
    const entries = await sitemap();
    const addressTool = entries.find((entry) => entry.url.endsWith('/text-tools/address-fa-to-en'));
    const datedBlogPost = entries.find(
      (entry) => entry.url.includes('/blog/') && entry.lastModified !== undefined,
    );

    expect(addressTool?.lastModified).toBeTruthy();
    expect(datedBlogPost?.lastModified).toBeTruthy();
  });

  it('derives blog-index freshness from real post dates', async () => {
    const entries = await sitemap();
    const blogIndex = entries.find((entry) => entry.url.endsWith('/blog'));

    expect(blogIndex?.lastModified).toBeTruthy();
    expect(String(blogIndex?.lastModified)).not.toBe('2099-12-31');
  });

  it.each([
    ['/text-tools/address-fa-to-en', '2026-11-13'],
    ['/tools/invoice-generator', '2026-11-21'],
    ['/career-tools/work-certificate', '2026-11-27'],
    ['/date-tools/date-difference', '2026-12-25'],
    ['/date-tools/shamsi-gregorian', '2026-12-25'],
    ['/date-tools/persian-calendar', '2026-12-25'],
    ['/date-tools/days-until', '2026-12-25'],
    ['/date-tools/event-reminder', '2026-12-25'],
    ['/date-tools/age-calculator', '2026-12-25'],
    ['/date-tools/weekday-finder', '2026-12-25'],
    ['/date-tools/holiday-checker', '2026-12-25'],
    ['/pdf-tools', '2026-12-12'],
    ['/writing-tools/formal-letter', '2026-12-12'],
  ])('reports the verified substantive update date for %s', async (path, lastModified) => {
    const entry = (await sitemap()).find(({ url }) => new URL(url).pathname === path);

    expect(entry?.lastModified).toBe(lastModified);
  });

  it('does not publish topic aliases that permanently redirect', async () => {
    const urls = new Set((await sitemap()).map((entry) => entry.url));
    const redirectedAliases = [
      '/topics/pdf-tools',
      '/topics/image-tools',
      '/topics/date-tools',
      '/topics/text-tools',
      '/topics/finance-tools',
    ];

    for (const route of redirectedAliases) {
      expect([...urls].some((url) => url.endsWith(route))).toBe(false);
    }
  });
});
