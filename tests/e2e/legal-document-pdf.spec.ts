import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const freelance = [
  ['طرف اول (کارفرما)', 'نمونه آزمایشی'],
  ['کد ملی طرف اول', '0012345679'],
  ['طرف دوم (پیمانکار)', 'پیمانکار آزمایشی'],
  ['موضوع خدمات', 'آزمون نسبت 2.5000 و کد REF-184'],
  ['مبلغ (تومان)', '1000000'],
  ['تاریخ شروع', '1400/01/28'],
] as const;

async function fillFields(page: Page, entries: ReadonlyArray<readonly [string, string]>) {
  for (const [label, value] of entries) await page.getByLabel(label, { exact: true }).fill(value);
}

test('legal PDF preserves amounts, dates and mixed identifiers in the downloaded document', async ({
  page,
}, testInfo) => {
  await page.goto('/tools/legal-document-generator');
  await fillFields(page, freelance);
  const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await consent.isVisible()) await consent.click();
  const generate = page.getByRole('button', { name: 'ساخت و دانلود PDF', exact: true });
  const [download] = await Promise.all([page.waitForEvent('download'), generate.click()]);
  expect(download.suggestedFilename()).toBe('freelance-document.pdf');
  const path = testInfo.outputPath('freelance.pdf');
  await download.saveAs(path);

  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await getDocument({
    data: new Uint8Array(readFileSync(path)),
    useSystemFonts: false,
  }).promise;
  try {
    const items = (await (await document.getPage(1)).getTextContent()).items;
    const content = items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
    for (const value of ['0012345679', '2.5000', 'REF-184', '1000000', '1400/01/28']) {
      expect(content).toContain(value);
    }
  } finally {
    await document.destroy();
  }
});

test('legal PDF reports a font download failure and allows a retry', async ({ page }) => {
  await page.goto('/tools/legal-document-generator');
  const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await consent.isVisible()) await consent.click();
  await fillFields(page, freelance);
  const font = '**/fonts/Vazirmatn-Regular.ttf';
  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));
  let blocked = 0;
  // After activation the service worker owns this fetch, so intercept its network request too.
  await page.context().route(font, async (route) => {
    blocked += 1;
    await route.abort();
  });
  const generate = page.getByRole('button', { name: 'ساخت و دانلود PDF', exact: true });
  await generate.click();
  const error = page.getByRole('alert').filter({ hasText: 'ساخت PDF انجام نشد' });
  await expect(error).toBeVisible();
  await expect(generate).toBeEnabled();
  expect(blocked).toBe(1);
  expect(downloads).toEqual([]);
  await page.context().unroute(font);
  const [download] = await Promise.all([page.waitForEvent('download'), generate.click()]);
  expect(await download.failure()).toBeNull();
  await expect(error).toHaveCount(0);
  expect(downloads).toEqual(['freelance-document.pdf']);
  const path = await download.path();
  if (!path) throw new Error('Missing retry PDF');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const retry = await getDocument({
    data: new Uint8Array(readFileSync(path)),
    useSystemFonts: false,
  }).promise;
  try {
    expect(retry.numPages).toBeGreaterThan(0);
    expect((await (await retry.getPage(1)).getTextContent()).items.length).toBeGreaterThan(0);
  } finally {
    await retry.destroy();
  }
});

test('rejects invalid legal input, rejects an earlier end date and exports when corrected', async ({
  page,
}) => {
  await page.goto('/tools/legal-document-generator');
  const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await consent.isVisible()) await consent.click();
  await fillFields(page, freelance);
  const downloads: string[] = [];
  page.on('download', (event) => downloads.push(event.suggestedFilename()));
  const submit = page.getByRole('button', { name: 'ساخت و دانلود PDF', exact: true });
  await fillFields(page, [
    ['مبلغ (تومان)', '-1000'],
    ['کد ملی طرف اول', '123456'],
    ['تاریخ شروع', '1405/13/40'],
    ['تاریخ پایان', '1404/01/01'],
  ]);
  await submit.click();
  await expect(page.getByRole('alert').filter({ hasText: 'خطاهای فرم' })).toBeVisible();
  for (const field of ['مبلغ (تومان)', 'کد ملی طرف اول', 'تاریخ شروع']) {
    await expect(page.getByLabel(field, { exact: true })).toHaveAttribute('aria-invalid', 'true');
  }
  await fillFields(page, [['تاریخ شروع', '۱۴۰۵/۰۱/۰۱']]);
  await expect(page.getByText('تاریخ پایان نباید پیش از تاریخ شروع باشد.')).toBeVisible();
  expect(downloads).toEqual([]);
  await fillFields(page, [
    ['مبلغ (تومان)', '۱٬۰۰۰٬۰۰۰'],
    ['کد ملی طرف اول', '0012345679'],
    ['تاریخ پایان', '۱۴۰۵/۰۲/۰۱'],
  ]);
  const [download] = await Promise.all([page.waitForEvent('download'), submit.click()]);
  expect(await download.failure()).toBeNull();
});

for (const [type, fields] of [
  [
    'rental',
    [
      ['مالک', 'مالک آزمایشی'],
      ['کد ملی مالک', '0012345679'],
      ['مستأجر', 'مستأجر آزمایشی'],
      ['آدرس ملک', 'نشانی ساختگی'],
      ['اجاره ماهانه (تومان)', '1200000'],
      ['ودیعه (تومان)', '0'],
      ['تاریخ شروع', '1405/01/02'],
      ['مدت اجاره (ماه)', '12'],
    ],
  ],
  [
    'receipt',
    [
      ['پرداخت‌کننده', 'پرداخت کننده آزمایشی'],
      ['کد ملی پرداخت‌کننده', '0012345679'],
      ['دریافت‌کننده', 'دریافت کننده آزمایشی'],
      ['مبلغ (تومان)', '1200000'],
      ['بابت', 'موضوع آزمایشی'],
      ['تاریخ', '1405/01/02'],
      ['روش پرداخت', 'نقدی'],
    ],
  ],
  [
    'promissory',
    [
      ['صادرکننده', 'صادرکننده آزمایشی'],
      ['کد ملی صادرکننده', '0012345679'],
      ['ذی‌نفع', 'ذینفع آزمایشی'],
      ['مبلغ (تومان)', '1200000'],
      ['تاریخ سررسید', '1405/01/02'],
      ['موضوع', 'موضوع آزمایشی'],
    ],
  ],
  [
    'employment',
    [
      ['کارفرما', 'کارفرمای آزمایشی'],
      ['کد ملی کارفرما', '0012345679'],
      ['کارمند', 'کارمند آزمایشی'],
      ['سمت شغلی', 'سمت آزمایشی'],
      ['حقوق ماهانه (تومان)', '1200000'],
      ['تاریخ شروع', '1405/01/02'],
      ['مدت قرارداد (ماه)', '12'],
    ],
  ],
] as const) {
  test(`legal PDF opens with intact numbers for ${type}`, async ({ page }, testInfo) => {
    await page.goto('/tools/legal-document-generator');
    const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
    if (await consent.isVisible()) await consent.click();
    await page.getByLabel('نوع سند', { exact: true }).selectOption(type);
    await fillFields(page, fields);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'ساخت و دانلود PDF', exact: true }).click(),
    ]);
    const file = testInfo.outputPath(`${type}.pdf`);
    await download.saveAs(file);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const document = await getDocument({
      data: new Uint8Array(readFileSync(file)),
      useSystemFonts: false,
    }).promise;
    try {
      expect(document.numPages).toBe(1);
      const items = (await (await document.getPage(1)).getTextContent()).items;
      const text = items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
      for (const value of ['0012345679', '1200000', '1405/01/02']) expect(text).toContain(value);
    } finally {
      await document.destroy();
    }
  });
}
