import { test, expect } from '@playwright/test';

test.skip(
  process.env['VERIFY_DECLARED_RATES'] !== 'true',
  'Requires an isolated enabled server and shared Redis',
);
test.use({ serviceWorkers: 'block' });
test('serves a populated board without a JavaScript-dependent loading state', async ({
  browser,
  page,
}) => {
  await page.goto('/market', { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('region', { name: 'قیمت‌های بازار ایران' }).locator('strong'),
  ).toHaveCount(2);
  const reader = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    for (const path of ['/market/gold-prices', '/market']) {
      await reader.goto(new URL(path, page.url()).href, { waitUntil: 'domcontentloaded' });
      const board = reader.getByRole('region', { name: 'قیمت‌های بازار ایران' });
      await expect(board).toBeVisible();
      await expect(board.locator('strong')).toHaveCount(2);
      await expect(reader.getByText('در حال دریافت', { exact: false })).toHaveCount(0);
    }
  } finally {
    await reader.close();
  }
});

test('keeps the source and explanation clear of the floating tools at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  for (const path of ['/market/gold-prices', '/market']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    if (path === '/market/gold-prices') {
      await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    }
    const tools = page.getByRole('button', { name: 'ابزارهای سریع', exact: true });
    await expect(tools).toBeVisible();
    const source = page.getByRole('link', { name: 'نرخ‌سنج', exact: true });
    await expect(source).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // The fixed button can cross every line as the reader scrolls.
    const textRight = await source.evaluate((link) => {
      const range = document.createRange();
      const paragraph = link.closest('p');
      if (!paragraph) throw new Error('Missing source paragraph');
      range.selectNodeContents(paragraph);
      return Math.max(...Array.from(range.getClientRects(), (rect) => rect.right));
    });
    expect(textRight).toBeLessThanOrEqual(
      await tools.evaluate((el) => el.getBoundingClientRect().left),
    );
    await source.click({ trial: true });
  }
});

for (const width of [320, 390, 1440]) {
  test(`declared feed and independent manual conversion at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const direct: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).hostname === 'nerkh.jahankhahan.shop') {
        direct.push(req.url());
      }
    });
    for (const path of ['/market/gold-prices', '/market']) {
      const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
      const board = page.getByRole('region', { name: 'قیمت‌های بازار ایران' });
      await expect(
        board.getByRole('heading', { name: 'نرخ اعلامی بازار آزاد تهران' }),
      ).toBeVisible();
      await expect(board.getByRole('link', { name: 'نرخ‌سنج' })).toHaveAttribute(
        'href',
        'https://nerkh.jahankhahan.shop/',
      );
      await expect(board.locator('strong')).toHaveCount(2);
      await expect(board.locator('strong')).toHaveText([/تومان/, /تومان/]);
      await expect(board).not.toContainText('فروش اسکناس');
      expect(await board.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const box = page.getByRole('region', { name: 'تبدیل قیمت دلاری به ریال' });
    await box.getByLabel('نرخ هر دلار (ریال)').fill('۱۰۰۰۰');
    await box.getByLabel('قیمت هر یورو (دلار)').fill('۲');
    await expect(box.getByRole('status')).toContainText('۲۰٬۰۰۰ ریال');
    expect(direct).toEqual([]);
  });
}
