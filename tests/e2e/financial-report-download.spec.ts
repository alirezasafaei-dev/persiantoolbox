import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

for (const [width, colorScheme] of [
  [320, 'dark'],
  [1440, 'light'],
] as const) {
  test(`manual financial report PDF matches preview at ${width} ${colorScheme}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme });
    await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'));
    await page.goto('/tools/report-generator');
    const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
    if (await consent.isVisible()) await consent.click();
    const toggle = page.getByRole('checkbox', { name: 'ورود دستی شاخص CPI' });
    const due = page.getByLabel('شاخص CPI سررسید', { exact: true });
    const pay = page.getByLabel('شاخص CPI پرداخت', { exact: true });
    await expect(async () => {
      await toggle.check();
      await expect(due).toBeVisible({ timeout: 1200 });
    }).toPass({ timeout: 10000 });
    const principal = page.getByLabel('مبلغ اصلی چک', { exact: true });
    const generate = page.getByRole('button', { name: 'دانلود گزارش PDF', exact: true });
    await principal.fill('10000000');
    await due.fill('100');
    await pay.fill('0');
    await expect(generate).toBeDisabled();
    await pay.fill('200');
    const preview = page.getByRole('region', { name: 'پیش‌نمایش گزارش', exact: true });
    await expect(preview).toContainText('۲۰٬۰۰۰٬۰۰۰');
    await expect(preview).toContainText('2.0000');
    const [download] = await Promise.all([page.waitForEvent('download'), generate.click()]);
    const file = testInfo.outputPath('financial-report.pdf');
    await download.saveAs(file);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await getDocument({
      data: new Uint8Array(readFileSync(file)),
      useSystemFonts: false,
    }).promise;
    try {
      expect(doc.numPages).toBe(1);
      const content = await (await doc.getPage(1)).getTextContent();
      const text = content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
      for (const value of ['10000000', '۲۰٬۰۰۰٬۰۰۰', '2.0000', '2026/12/27', 'CPI']) {
        expect(text).toContain(value);
      }
      expect(text).not.toContain('بانک مرکزی');
      expect(text).toContain('تأیید رسمی');
    } finally {
      await doc.destroy();
    }
  });
}
