import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });
test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? '');
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(origin.hostname);
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin || !['HEAD', 'GET'].includes(route.request().method()))
      return route.abort();
    return route.continue();
  });
  await page.goto('/tools/retirement-calculator');
  await page.getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
  await page.locator('#current-age').fill('40');
  await page.locator('#retirement-age').fill('41');
  await page.locator('#current-salary').fill('10000000');
  await page.locator('#annual-increase').fill('0');
  await page.locator('#contribution-rate').fill('7');
  await page.getByRole('button', { name: 'محاسبه کن' }).click();
});

test('retirement scenario never saves stale results alongside edited ages', async ({ page }) => {
  const save = page.getByRole('button', { name: 'ذخیره سناریو' });
  await expect(save).toBeVisible();
  await page.locator('#retirement-age').fill('42');
  await expect(save).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'نتایج محاسبه' })).toHaveCount(0);
});

test('a percent is applied once to twelve fixed monthly payments', async ({ page }) => {
  const contribution = page.getByText('مجموع حق بیمه پرداختی', { exact: false }).first();
  const amount = await contribution.evaluate(
    (element) =>
      element.querySelector('strong')?.textContent ?? element.nextElementSibling?.textContent,
  );
  const digits = amount
    ?.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\D/g, '');
  expect(digits).toBe('8400000');
  await expect(page.getByText('۷۰۰٬۰۰۰ تومان', { exact: true })).toBeVisible();
  await expect(page.getByText('برآورد مستمری پایه ماهانه')).toHaveCount(0);
});

test('requires both insured inputs, keeps the displayed projection separate and saves one local snapshot', async ({
  page,
}) => {
  const years = page.locator('#insured-years');
  const average = page.locator('#insured-average');
  const submit = page.getByRole('button', { name: 'محاسبه کن' });
  const amount = page.getByText('برآورد مستمری پایه ماهانه', { exact: true });
  await years.fill('۳۶');
  await submit.click();
  await expect(page.getByRole('alert').filter({ hasText: /میانگین/ })).toBeVisible();
  await expect(amount).toHaveCount(0);
  await average.fill('۱۲٬۰۰۰٬۰۰۰');
  await submit.click();
  await expect(amount).toBeVisible();
  await expect(page.getByText('۱۴٬۰۰۰٬۰۰۰ تومان', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ذخیره سناریو' }).click();
  await expect(page.getByRole('status').filter({ hasText: /مرورگر ذخیره شد/ })).toBeVisible();
  await page.getByRole('link', { name: /مدیریت ذخیره/ }).click();
  await page.getByRole('button', { name: 'نمایش ذخیره‌های مالی این مرورگر' }).click();
  const note = page.locator('article').filter({ hasText: 'بازنشستگی' });
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('۱۴٬۰۰۰٬۰۰۰');
  await expect(note).toContainText('۸٬۴۰۰٬۰۰۰');
  await page.reload();
  await expect(note).toHaveCount(0);
  await page.getByRole('button', { name: 'نمایش ذخیره‌های مالی این مرورگر' }).click();
  await expect(note).toContainText('۱۴٬۰۰۰٬۰۰۰');
  await note.getByRole('button', { name: /حذف/ }).click();
  await page.getByRole('button', { name: 'تأیید حذف از مرورگر' }).click();
  await expect(note).toHaveCount(0);
  await page.goBack();
  await expect(years).toBeVisible();
  await average.fill('0');
  await submit.click();
  await expect(amount).toHaveCount(0);
});
