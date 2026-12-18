import { test, expect } from '@playwright/test';
test.use({ javaScriptEnabled: false, serviceWorkers: 'block' });
for (const width of [320, 360, 390, 412]) {
  test(`separates domestic quotes from gold estimates at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/market/gold-prices', '/market']) {
      // The external Enamad image can hold load open without JavaScript. Check the DOM and fonts.
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
        'href',
        `https://persiantoolbox.ir${path}`,
      );
      const box = page.getByRole('region', { name: 'قیمت‌های بازار ایران' });
      await expect(box.getByRole('heading', { name: 'نرخ بازار ایران' })).toBeVisible();
      await expect(box).toContainText('نرخ بازار فعلاً در دسترس نیست');
      await expect(box).toContainText('فروش اسکناس دلار بازار آزاد تهران');
      await expect(box).toContainText('هر گرم طلای ۱۸ عیار (۷۵۰)');
      await expect(box.locator('a')).toHaveCount(2);
      await expect(box).not.toContainText(/Tether|ExchangeRate|[۰-۹0-9]٬/);
      if (path.endsWith('gold-prices')) {
        for (const value of [
          await page.title(),
          await page.locator('meta[name=description]').getAttribute('content'),
          await page.locator('h1').innerText(),
        ]) {
          expect(value).toContain('برآورد جهانی');
          expect(value).not.toMatch(/لحظه‌ای|داخلی|سکه|امروز/);
        }
        await expect(page.getByRole('link', { name: 'مشاهدهٔ برآورد جهانی طلا' })).toHaveAttribute(
          'href',
          '/market#global-gold',
        );
      }
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1);
    }
  });
}
