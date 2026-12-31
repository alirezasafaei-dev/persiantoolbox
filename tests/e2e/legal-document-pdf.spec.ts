import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('legal PDF preserves amounts, dates and mixed identifiers in the downloaded document', async ({
  page,
}, testInfo) => {
  await page.goto('/tools/legal-document-generator');
  for (const [label, value] of [
    ['طرف اول (کارفرما)', 'نمونه آزمایشی'],
    ['کد ملی طرف اول', '0012345679'],
    ['موضوع خدمات', 'آزمون نسبت 2.5000 و کد REF-184'],
    ['مبلغ (تومان)', '1000000'],
    ['تاریخ شروع', '1400/01/28'],
  ] as const) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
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
