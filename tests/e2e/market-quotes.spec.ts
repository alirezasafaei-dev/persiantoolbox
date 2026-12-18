import { expect, test } from '@playwright/test';

// Keep the service worker from routing this mocked API request to the server.
test.use({ serviceWorkers: 'block' });

test('keeps reference exchange rates separate from unavailable Iranian market rates', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await page.route('**/api/market', async (route) => {
    calls += 1;
    if (calls > 1) {
      await route.fulfill({ status: 503, json: { ok: false } });
      return;
    }
    await route.fulfill({
      json: {
        ok: true,
        data: {
          timestamp: Date.UTC(2026, 11, 6),
          currencies: { EUR: { code: 'EUR', name: 'یورو', rate: 0.92 } },
          gold: { pricePerGram: 4051005 },
          crypto: {},
          sources: ['ExchangeRate-API', 'CoinGecko'],
          freshness: 'cached',
        },
      },
    });
  });
  await page.goto('/market');
  const consent = page.getByRole('dialog', { name: 'cookie consent' });
  await expect(consent).toBeVisible();
  await consent.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await expect(consent).toBeHidden();
  await expect(page.locator('#market-item-list')).toBeAttached({ timeout: 20_000 });
  const domestic = page.getByRole('region', { name: 'قیمت‌های بازار ایران' });
  await expect(domestic).toContainText('نرخ بازار فعلاً در دسترس نیست');
  expect(calls).toBe(0);

  await page.getByRole('button', { name: 'دریافت نرخ‌های مرجع' }).click();
  await expect(page.getByRole('heading', { name: 'نرخ مرجع ارز' })).toBeVisible();
  await expect(page.getByText('دادهٔ ذخیره‌شده')).toBeVisible();
  await expect(page.getByText('۰٫۹۲', { exact: true })).toBeVisible();
  await expect(domestic).not.toContainText('۰٫۹۲');
  await expect(domestic).not.toContainText('۴٬۰۵۱٬۰۰۵');
  await expect(page.getByRole('heading', { name: 'برآورد جهانی طلا' })).toBeVisible();
  await expect(page.getByText('۴٬۰۵۱٬۰۰۵ ریال')).toBeVisible();
  expect(calls).toBe(1);

  await page.getByRole('button', { name: 'بروزرسانی', exact: true }).click();
  await expect(page.getByText('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.')).toBeVisible();
  await expect(page.getByText('۰٫۹۲', { exact: true })).toHaveCount(0);
  await expect(domestic).toContainText('در دسترس نیست');
  await expect(page.getByText('۴٬۰۵۱٬۰۰۵ ریال')).toHaveCount(0);
  expect(calls).toBe(2);
});
