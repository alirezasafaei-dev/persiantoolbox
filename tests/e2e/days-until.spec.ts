import { expect, test } from '@playwright/test';

const path = '/date-tools/days-until';
const canonical = `https://persiantoolbox.ir${path}`;

test('preserves a target entered while scripts are loading', async ({ page }) => {
  let release = () => {};
  const scripts = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
    await scripts;
    await route.continue();
  });
  try {
    await page.goto(path, { waitUntil: 'commit' });
    const input = page.getByLabel('تاریخ مقصد');
    const calculate = page.getByRole('button', { name: 'محاسبه', exact: true });
    await input.fill('۱۴۰۵/۰۱/۱۱');
    await expect(calculate).toBeDisabled();
    release();
    await expect(calculate).toBeEnabled();
    await expect(input).toHaveValue('۱۴۰۵/۰۱/۱۱');
    await calculate.click();
    await expect(page.getByRole('status').filter({ hasText: '۱۴۰۵/۰۱/۱۱' })).toBeVisible();
  } finally {
    release();
  }
});

test.describe('Countdown without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('links the calendar and category to one indexable page with dated answers', async ({
    page,
    request,
  }) => {
    for (const source of ['/date-tools', '/date-tools/persian-calendar']) {
      const response = await page.goto(source, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.locator(`main a[href="${path}"]`).first()).toBeVisible();
    }
    await page.locator(`main a[href="${path}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('تا تاریخ دلخواه چند روز مانده؟');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,\s*follow/);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /به وقت تهران/);
    await expect(page.locator('main time[datetime]').first()).toHaveAttribute(
      'datetime',
      /^\d{4}-\d{2}-\d{2}$/,
    );
    await expect(page.getByLabel('تاریخ مقصد')).toBeHidden();
    await expect(page.getByText('تا آخرین روز اسفند', { exact: false }).first()).toBeVisible();
    const counts = await page
      .getByRole('region', { name: 'پایان سال و آغاز سال بعد' })
      .locator('dd')
      .allTextContents();
    const english = (s: string) =>
      Number(s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, ''));
    expect(counts).toHaveLength(2);
    const [last = '', next = ''] = counts;
    expect(last).toMatch(/^(امروز|[۰-۹]+ روز)$/);
    expect(next).toMatch(/^[۰-۹]+ روز$/);
    expect(english(next)).toBe(english(last) + 1);
    await expect(page.getByText(/از ۱ تا ۱۱ فروردین/).first()).toBeVisible();
    await expect(page.locator('main a[href="/date-tools/date-difference"]').first()).toBeVisible();
    const types = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.flatMap((s) => {
        const parsed = JSON.parse(s.textContent ?? '{}');
        return (parsed['@graph'] ?? [parsed]).map((n: Record<string, string>) => n['@type']);
      }),
    );
    expect(types.filter((t) => t === 'BreadcrumbList')).toHaveLength(1);
    expect(types.filter((t) => t === 'SoftwareApplication')).toHaveLength(1);
    const xml = await request.get('/sitemap.xml');
    expect(xml.status()).toBe(200);
    expect((await xml.text()).split(`<loc>${canonical}</loc>`)).toHaveLength(2);
  });
});

for (const width of [320, 390, 1440]) {
  test(`counts a date without sending the target at ${width}px`, async ({ page, baseURL }) => {
    const origin = new URL(path, baseURL).origin;
    const leaked: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.name));
    await page.route('**/*', (route) => {
      const req = route.request();
      const raw = `${req.url()} ${req.postData() ?? ''}`;
      if (
        ['۱۴۰۵۰۱۱۱', '١٤٠٥-۰۱-11', '2026-03-19'].some(
          (s) => raw.includes(s) || raw.includes(encodeURIComponent(s)),
        )
      ) {
        leaked.push(new URL(req.url()).pathname);
      }
      return new URL(req.url()).origin === origin ? route.continue() : route.abort();
    });
    await page.setViewportSize({ width, height: 800 });
    await page.clock.setFixedTime(new Date('2026-03-20T20:30:01Z'));
    const res = await page.goto(path, { waitUntil: 'load' });
    expect(res?.status()).toBe(200);
    const reject = page.getByRole('button', { name: 'رد همه', exact: true });
    if (await reject.isVisible()) {
      await reject.click();
    }
    await expect(page.locator('main time[datetime]').first()).toHaveAttribute(
      'datetime',
      '2026-03-21',
    );
    const input = page.getByLabel('تاریخ مقصد');
    await expect(input).toBeInViewport({ ratio: 1 });
    await input.fill('۱۴۰۵۰۱۱۱');
    await input.press('Enter');
    const result = page.getByRole('status').filter({ hasText: '۱۰ روز مانده' });
    await expect(result).toContainText('۱ هفته و ۳ روز');
    await expect(result).toBeInViewport({ ratio: 1 });
    await input.fill('۱۴۰۴/۱۲/۳۰');
    await input.press('Enter');
    await expect(
      page.getByRole('alert').filter({ hasText: 'تاریخ شمسی معتبر نیست' }),
    ).toBeVisible();
    await expect(result).not.toBeVisible();
    await input.fill('١٤٠٥-۰۱-11');
    await page.getByRole('button', { name: 'محاسبه', exact: true }).click();
    await expect(result).toBeVisible();
    await expect(result.getByRole('button', { name: 'کپی نتیجه' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'میلادی', exact: true }).click();
    await expect(input).toHaveValue('');
    await input.fill('2026-03-19');
    await input.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: '۲ روز گذشته' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    expect(errors).toEqual([]);
    expect(leaked).toEqual([]);
  });
}
