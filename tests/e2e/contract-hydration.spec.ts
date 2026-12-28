import { expect, test } from '@playwright/test';

for (const [slug, field, width] of [
  ['sale-agreement', 'نام و نام خانوادگی *', 390],
  ['lease-agreement', 'نام و نام خانوادگی *', 1440],
  ['salon-contract', 'نام سالن', 360],
  ['vehicle-sale', 'نام کامل', 320],
  ['employment-contract', 'نام کارفرما *', 390],
  ['rental-lease', 'landlord.name', 320],
  ['construction-contractor', 'client.name', 390],
] as const) {
  test(`protects ${slug} input before hydration and while restoring the draft`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });

    try {
      const area = slug === 'employment-contract' ? 'career-tools' : 'contract-tools';
      await page.goto(`/${area}/${slug}`, { waitUntil: 'commit' });
      const wizard = field.includes('.');
      const name = wizard
        ? page.locator(`[id="${field}"]`)
        : page.getByLabel(field, { exact: true }).first();
      const proceed = page.getByRole('button', { name: wizard ? /مرحله بعد/ : /^دانلود$/ }).first();
      await expect(name).toBeVisible();
      await expect(name).toBeDisabled({ timeout: 2000 });
      await expect(proceed).toBeDisabled({ timeout: 2000 });
      release();
      await expect(name).toBeEnabled();
      await name.fill('نام آزمایشی');
      await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
      await proceed.click();
      await expect(page.getByRole('alert').first()).toBeVisible();
      await expect(name).toHaveValue('نام آزمایشی');
    } finally {
      release();
    }
  });
}
