import { test, expect, type Page } from '@playwright/test';

async function openTool(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
}

test('refocusing a completed mobile number keeps its normalized value and supports replacement', async ({
  page,
}) => {
  await openTool(page, '/validation-tools/mobile');
  const field = page.getByLabel('موبایل ایران', { exact: true });
  const copy = page.getByRole('button', { name: 'کپی مقدار', exact: true });
  await field.pressSequentially(`98${'0'.repeat(8)}`);
  await field.press('Tab');
  const displayed = await field.inputValue();
  expect(displayed.replaceAll(' ', '')).toEqual(`098${'0'.repeat(8)}`);
  await field.focus();
  await expect(field).toHaveValue(displayed);
  await field.press('Tab');
  await field.fill('');
  await expect(field).toHaveValue('');
  await expect(copy).toBeDisabled();
  await field.pressSequentially(`+989${'0'.repeat(9)}`);
  await field.press('Tab');
  expect((await field.inputValue()).replaceAll(' ', '')).toEqual(`09${'0'.repeat(9)}`);
  await expect(copy).toBeEnabled();
});

test('reload clears the mobile input and its copy action together', async ({ page }) => {
  await openTool(page, '/validation-tools/mobile');
  const field = page.getByLabel('موبایل ایران', { exact: true });
  const copy = page.getByRole('button', { name: 'کپی مقدار', exact: true });
  await field.fill(`09${'0'.repeat(9)}`);
  await expect(copy).toBeEnabled();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(field).toHaveValue('');
  await expect(copy).toBeDisabled();
});

test('QR reload restores a consistent empty input, size and action', async ({ page }) => {
  await openTool(page, '/validation-tools/image-to-qr');
  const field = page.getByLabel('متن یا URL', { exact: true });
  const size = page.getByLabel('اندازه خروجی', { exact: true });
  const action = page.getByRole('button', { name: 'تولید QR Code', exact: true });
  const save = page.getByRole('button', { name: 'دانلود QR Code', exact: true });
  await field.fill('QA-reload');
  await size.selectOption('800');
  await action.click();
  await expect(save).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(field).toHaveValue('');
  await expect(size).toHaveValue('400');
  await expect(action).toBeDisabled();
  await expect(save).toHaveCount(0);
  await field.fill('بعد از بازخوانی');
  await action.click();
  await expect(page.getByAltText('QR Code تولید شده')).toBeVisible();
  await expect
    .poll(() =>
      page.getByAltText('QR Code تولید شده').evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBe(400);
});

test('reload discards local extraction data with the result', async ({ page }) => {
  await openTool(page, '/text-tools/extract-info');
  const field = page.getByLabel('متن ورودی', { exact: true });
  await field.fill('مقدار -27.50');
  const result = page.getByText('-27.50', { exact: true });
  await expect(result).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(field).toHaveValue('');
  await expect(result).toHaveCount(0);
});

test('reload discards address inputs with the preview', async ({ page }) => {
  await openTool(page, '/text-tools/address-fa-to-en');
  const field = (name: string) => page.getByLabel(name, { exact: true }).first();
  const inputs = [
    ['استان', 'تهران'],
    ['شهر', 'تهران'],
    ['خیابان', 'ولیعصر'],
    ['پلاک', '۱۲'],
    ['کدپستی', '۱۲۳۴۵۶۷۸۹۰'],
  ] as const;
  for (const [label, value] of inputs) await field(label).fill(value);
  await expect(field('خروجی تک‌خطی')).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });
  for (const [label] of inputs) await expect(field(label)).toHaveValue('');
  await expect(field('خروجی تک‌خطی')).toHaveCount(0);
});

test('server HTML keeps local controls disabled until their handlers are ready', async ({
  browser,
  baseURL,
}) => {
  const staticContext = await browser.newContext({
    javaScriptEnabled: false,
    ...(baseURL ? { baseURL } : {}),
  });
  try {
    const page = await staticContext.newPage();
    const states: Record<string, boolean> = {};
    for (const [path, name] of [
      ['/validation-tools/image-to-qr', 'متن یا URL'],
      ['/validation-tools/mobile', 'موبایل ایران'],
      ['/text-tools/extract-info', 'متن ورودی'],
      ['/text-tools/address-fa-to-en', 'پلاک'],
    ] as const) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const field = page.getByLabel(name, { exact: true }).first();
      await expect.soft(field).toBeVisible();
      states[name] = await field.isDisabled();
    }
    expect(states).toEqual({
      'متن یا URL': true,
      'موبایل ایران': true,
      'متن ورودی': true,
      پلاک: true,
    });
  } finally {
    await staticContext.close();
  }
});
