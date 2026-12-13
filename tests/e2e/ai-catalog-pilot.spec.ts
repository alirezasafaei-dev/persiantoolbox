import { expect, test } from '@playwright/test';

test.describe('Discover catalog before hydration', () => {
  test.use({ javaScriptEnabled: false });

  for (const width of [390, 1440]) {
    test(`serves the catalog and its guide at ${width}px`, async ({ page, request, baseURL }) => {
      await page.setViewportSize({ width, height: 900 });
      const origin = new URL('/ai', baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto('/ai', { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      expect(response?.headers()['x-robots-tag'] ?? '').not.toContain('noindex');
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
        'href',
        'https://persiantoolbox.ir/ai',
      );
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,/);
      const heading = page.getByRole('heading', { name: 'کاتالوگ ابزارهای هوش مصنوعی', level: 1 });
      await expect(heading).toBeVisible();
      await expect(heading.locator('xpath=ancestor::div[@dir="rtl"][1]')).toBeVisible();
      for (const name of ['Qwen', 'Mistral Vibe', 'CapCut']) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: `منبع رسمی ${name}` })).toHaveAttribute(
          'href',
          /^https:\/\//,
        );
      }
      const categories = page.getByRole('navigation', { name: 'دسته‌های ابزار هوش مصنوعی' });
      await expect(categories.getByRole('link')).toHaveCount(2);
      await expect(
        page.getByRole('region', { name: 'دستیار هوشمند' }).getByRole('article'),
      ).toHaveCount(2);
      await categories.getByRole('link', { name: 'ویرایش ویدیو' }).press('Enter');
      await expect(page.getByRole('region', { name: 'ویرایش ویدیو' })).toBeFocused();
      const videoRegion = page.getByRole('region', { name: 'ویرایش ویدیو' });
      expect(new URL(page.url()).hash).toBe(`#${await videoRegion.getAttribute('id')}`);
      await expect(page.locator('#capcut')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      const sitemap = await (await request.get('/sitemap.xml')).text();
      expect(sitemap).toContain('<loc>https://persiantoolbox.ir/ai</loc>');
      expect(sitemap).toContain('<loc>https://persiantoolbox.ir/blog/api-key-security</loc>');

      await page
        .getByRole('link', { name: 'راهنمای حفاظت از کلید API', exact: true })
        .press('Enter');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'حفاظت از کلید API در پروژه‌های هوش مصنوعی',
      );
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
        'href',
        'https://persiantoolbox.ir/blog/api-key-security',
      );
      await expect(
        page.getByRole('heading', { name: 'مثال عملی برای یک ابزار تولید متن' }),
      ).toBeVisible();
      const image = await request.get('/images/blog/api-key-security/cover.png');
      expect(image.status()).toBe(200);
      expect(image.headers()['content-type']).toContain('image/png');
    });
  }
});
