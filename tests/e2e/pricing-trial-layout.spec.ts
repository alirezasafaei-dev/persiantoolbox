import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`keeps plans in place when the guest offer loads at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let release = () => {};
    const trialResponse = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/trial', async (route) => {
      await trialResponse;
      await route.fulfill({ status: 401, json: { ok: false } });
    });

    try {
      await page.goto('/pricing', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      const comparison = page.getByRole('heading', { name: 'مقایسه نسخه رایگان و حرفه‌ای' });
      const purchase = page.getByRole('heading', { name: 'خرید تکی', exact: true });
      const offer = page.getByRole('heading', { name: 'هدیه ثبت‌نام' });
      await expect(comparison).toBeVisible();
      await expect(purchase).toBeVisible();
      await expect(offer).toHaveCount(0);
      const top = () =>
        Promise.all([
          comparison.evaluate((element) => element.getBoundingClientRect().top + window.scrollY),
          purchase.evaluate((element) => element.getBoundingClientRect().top + window.scrollY),
        ]);
      const [comparisonBefore, purchaseBefore] = await top();

      release();

      await expect(offer).toBeVisible();
      await expect(page.getByText(/حساب‌های جدید واجد شرایط ۱ اعتبار هدیه/)).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'ساخت حساب و بررسی شرایط هدیه' }),
      ).toHaveAttribute('href', '/account');
      const [comparisonAfter, purchaseAfter] = await top();
      expect(Math.abs(comparisonAfter - comparisonBefore)).toBeLessThan(1);
      expect(Math.abs(purchaseAfter - purchaseBefore)).toBeLessThan(1);
    } finally {
      release();
    }
  });
}
