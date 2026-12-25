import { expect, test, type Locator, type Page } from '@playwright/test';

async function touchTarget(control: Locator) {
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(43.5);
  expect(box?.height).toBeGreaterThanOrEqual(43.5);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
}

for (const width of [320, 360, 390]) {
  test(`date tools keep valid civil dates and usable controls at ${width}px`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const origin = new URL('/date-tools', baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
        ? route.continue()
        : route.abort(),
    );
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-26T12:00:00Z'));

    async function open(slug: string) {
      await page.goto(`/date-tools/${slug}`, { waitUntil: 'domcontentloaded' });
      const consent = page.getByRole('dialog', { name: 'cookie consent' });
      if (await consent.isVisible()) {
        await consent.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
      }
      await expect(page.locator('main h1')).toBeVisible();
      const share = page.getByRole('group', { name: 'اشتراک‌گذاری نتیجه' });
      await touchTarget(share.getByRole('link', { name: 'اشتراک‌گذاری در تلگرام' }));
      await touchTarget(share.getByRole('button', { name: 'کپی لینک', exact: true }));
      await noOverflow(page);
    }

    await open('shamsi-gregorian');
    await touchTarget(page.getByRole('button', { name: 'شمسی به میلادی', exact: true }));
    await touchTarget(page.getByRole('button', { name: 'میلادی به شمسی', exact: true }));
    await page.getByLabel('سال شمسی', { exact: true }).fill('۹۷۸');
    await page.getByLabel('ماه شمسی', { exact: true }).fill('۱');
    await page.getByLabel('روز شمسی', { exact: true }).fill('۱');
    await expect(page.getByText('1599-03-21', { exact: true })).toBeVisible();
    await touchTarget(page.getByRole('button', { name: 'کپی', exact: true }));
    await page.getByLabel('سال شمسی', { exact: true }).fill('۱۴۰۵');
    await page.getByLabel('ماه شمسی', { exact: true }).fill('۱۲');
    await page.getByLabel('روز شمسی', { exact: true }).fill('۳۰');
    await expect(page.locator('main').getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'کپی', exact: true })).toHaveCount(0);
    await noOverflow(page);

    await open('age-calculator');
    await touchTarget(page.getByRole('button', { name: 'تولد شمسی', exact: true }));
    await touchTarget(page.getByRole('button', { name: 'تولد میلادی', exact: true }));
    await page.getByLabel('سال تولد').fill('۹۷۸');
    await page.getByLabel('ماه تولد').fill('۱');
    await page.getByLabel('روز تولد').fill('۱');
    await expect(page.getByText(/427 سال و 9 ماه و 5 روز/)).toBeVisible();
    await page.getByRole('button', { name: 'تولد میلادی', exact: true }).click();
    await page.getByLabel('سال تولد').fill('2026');
    await page.getByLabel('ماه تولد').fill('12');
    await page.getByLabel('روز تولد').fill('27');
    await expect(page.locator('main').getByRole('alert')).toContainText(
      'تاریخ تولد نمی‌تواند در آینده باشد',
    );
    await noOverflow(page);

    await open('weekday-finder');
    await touchTarget(page.getByRole('button', { name: 'تاریخ شمسی', exact: true }));
    await touchTarget(page.getByRole('button', { name: 'تاریخ میلادی', exact: true }));
    await page.getByRole('button', { name: 'تاریخ میلادی', exact: true }).click();
    await page.getByLabel('سال', { exact: true }).fill('1600');
    await page.getByLabel('ماه', { exact: true }).fill('1');
    await page.getByLabel('روز', { exact: true }).fill('1');
    await expect(page.getByText('978/10/11', { exact: true })).toBeVisible();
    const offset = page.getByLabel('جابجایی روز');
    await expect(offset).toHaveAttribute('inputmode', 'numeric');
    await offset.fill('۱');
    const toggleSign = page.getByRole('button', { name: 'تغییر علامت جابه‌جایی' });
    await touchTarget(toggleSign);
    await toggleSign.click();
    await expect(offset).toHaveValue('-1');
    await expect(page.getByText('978/10/10', { exact: true })).toBeVisible();
    await noOverflow(page);

    await open('persian-calendar');
    for (const name of ['ماه قبل', 'ماه بعد', 'امروز', 'نمایش ماه']) {
      await touchTarget(page.getByRole('button', { name, exact: true }));
    }
    await page.getByLabel('سال تقویم').fill('۱۴۰۳');
    await page.getByLabel('ماه تقویم').selectOption('12');
    await page.getByRole('button', { name: 'نمایش ماه', exact: true }).click();
    await expect(page.getByText('اسفند 1403', { exact: true })).toBeVisible();
    await expect(page.getByText('۳۰', { exact: true })).toBeVisible();
    await noOverflow(page);

    await open('date-difference');
    await touchTarget(page.getByRole('button', { name: 'تاریخ شمسی', exact: true }));
    await touchTarget(page.getByRole('button', { name: 'تاریخ میلادی', exact: true }));
    await noOverflow(page);

    await open('days-until');
    await touchTarget(page.getByRole('button', { name: 'محاسبه', exact: true }));
    await expect(page.getByText(/هشت رقم بدون جداکننده/)).toBeVisible();
    await noOverflow(page);
  });
}
