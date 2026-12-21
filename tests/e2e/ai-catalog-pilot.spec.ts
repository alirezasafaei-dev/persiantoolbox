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
      for (const name of [
        'Qwen',
        'Mistral Vibe',
        'CapCut',
        'Google Flow',
        'AI Hub',
        'Picsart',
        'Photo Lab',
        '1xAi',
        'Dreamina',
      ]) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: `منبع رسمی ${name}` })).toHaveAttribute(
          'href',
          /^https:\/\//,
        );
      }
      await expect(page.locator('#picsart')).toContainText('هنگام ذخیره اشتراک بخواهد');
      await expect(page.locator('#photo-lab')).toContainText(
        'بعضی افکت‌های هوش مصنوعی اشتراک می‌خواهند',
      );
      await expect(page.locator('#photo-lab time')).toHaveAttribute('datetime', '2026-12-13');
      await expect(page.locator('#google-flow')).toContainText(
        'ایران در فهرست رسمی مناطق پشتیبانی‌شده نیست',
      );
      await expect(
        page.getByRole('link', { name: 'منبع دسترسی منطقه‌ای Google Flow' }),
      ).toHaveAttribute('href', 'https://support.google.com/flow/answer/16353544?hl=en');
      await expect(page.locator('#ai-hub')).toContainText(
        'ورود، سهمیه، هزینه و دسترسی منطقه‌ای را هر دستیار تعیین می‌کند',
      );
      await expect(page.locator('[id="1xai"]')).toContainText('۳ پیام رایگان در روز');
      await expect(page.locator('#dreamina')).toContainText('به حساب و منطقه بستگی دارد');
      const categories = page.getByRole('navigation', { name: 'دسته‌های ابزار هوش مصنوعی' });
      await expect(categories.getByRole('link')).toHaveCount(5);
      await expect(
        page.getByRole('region', { name: 'دستیار هوشمند' }).getByRole('article'),
      ).toHaveCount(3);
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
      await expect(page.getByText('راهنمای اولیهٔ حفاظت از کلید API در Discover')).toBeVisible();
      await expect(
        page.locator('a[href^="https://llm.persiantoolbox.ir/guides/api-key-security"]'),
      ).toHaveCount(0);
      const image = await request.get('/images/blog/api-key-security/cover.png');
      expect(image.status()).toBe(200);
      expect(image.headers()['content-type']).toContain('image/png');
    });
  }
});

test.describe('Iranian AI comparison guide', () => {
  test.use({ javaScriptEnabled: false });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`links the whole cover to the article on mobile in ${colorScheme} mode`, async ({
      page,
      request,
      baseURL,
    }) => {
      const title = '۳ سرویس هوش مصنوعی ایرانی با سهمیهٔ رایگان برای چت فارسی';
      const articlePath = '/blog/iranian-ai-free-plans';
      const coverPath = '/images/blog/iranian-ai-free-plans/cover.webp';
      const canonical = `https://persiantoolbox.ir${articlePath}`;
      await page.setViewportSize({ width: 320, height: 800 });
      await page.emulateMedia({ colorScheme });
      const origin = new URL('/ai', baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );

      expect((await page.goto('/ai', { waitUntil: 'domcontentloaded' }))?.status()).toBe(200);
      const region = page.getByRole('region', { name: 'راهنمای منتخب' });
      const card = region.getByRole('link', { name: title, exact: true });
      await expect(card).toHaveAttribute('href', articlePath);
      await expect(card.getByRole('heading', { name: title })).toBeVisible();
      await expect
        .poll(() =>
          card
            .locator('img')
            .evaluate((img) => (img instanceof HTMLImageElement ? img.naturalWidth : 0)),
        )
        .toBe(1200);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      await card.focus();
      await expect(card).toBeFocused();
      await expect(card).toHaveCSS('outline-width', '2px');
      const response = page.waitForResponse((res) => new URL(res.url()).pathname === articlePath);
      await card.press('Enter');
      expect((await response).status()).toBe(200);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', canonical);
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,/);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        `https://persiantoolbox.ir${coverPath}`,
      );
      await expect(page.getByRole('link', { name: 'تعرفهٔ رسمی وان‌ایکس‌ای‌آی' })).toHaveAttribute(
        'href',
        'https://1xai.ir/plans',
      );
      await expect(
        page.getByRole('link', { name: 'ویرایشگر فارسی جعبه ابزار فارسی' }),
      ).toHaveAttribute('href', '/writing-tools/persian-writing-studio');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      const image = await request.get(coverPath);
      expect(image.status()).toBe(200);
      expect(image.headers()['content-type']).toContain('image/webp');
      const sitemap = await request.get('/sitemap.xml');
      expect(sitemap.status()).toBe(200);
      expect(await sitemap.text()).toContain(`<loc>${canonical}</loc>`);
    });
  }
});
