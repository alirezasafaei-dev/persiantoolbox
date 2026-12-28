import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { creditDatabase, withLocalCreditAccount } from './support/local-credit-account';
test.use({ serviceWorkers: 'block', timezoneId: 'America/Los_Angeles' });
if (creditDatabase) test.use({ trace: 'off', screenshot: 'off', video: 'off' });
for (const type of ['invoice', 'receipt', 'proforma'] as const) {
  test(`${type} delivers PDF and Word with one confirmed business credit and no document upload`, async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!creditDatabase, 'Requires an isolated credit fixture');
    test.setTimeout(180000);
    await withLocalCreditAccount(page, baseURL, async (ledger) => {
      const marker = 'BIZ-QA-3851';
      const sent: string[] = [];
      const requestKeys: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes(marker) || req.postData()?.includes(marker))
          sent.push('document data');
        if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/export/token')
          requestKeys.push(Object.keys(req.postDataJSON()).sort().join(','));
      });
      const premium = page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/subscription/status',
      );
      await page.goto(`/business-tools/document-studio?type=${type}`);
      await premium;
      await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
      const next = () => page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
      await page.locator('#فروشنده-name').fill('فروشنده نمونه');
      await page.locator('#فروشنده-nationalId').fill('۰۰۱۲۳۴۵۶۷۹');
      await page.locator('#فروشنده-email').fill('sender@example.invalid');
      await next();
      await page.locator('#خریدار-name').fill('مشتری نمونه');
      await next();
      await page.getByPlaceholder('شرح کالا/خدمت').first().fill('خدمات آزمایشی');
      await page.getByLabel('قیمت واحد', { exact: true }).first().fill('750000');
      await next();
      await page.locator('#doc-number').fill('PT-BIZ');
      await page.locator('#doc-date').fill('2026-03-21');
      await page.locator('#doc-footer').fill(marker);
      if (type === 'receipt') {
        await page.getByLabel('روش پرداخت', { exact: true }).fill('پرداخت نقدی');
        await page.getByLabel('شماره پیگیری', { exact: true }).fill('REF-381');
        await page.getByLabel('شماره فاکتور مرتبط', { exact: true }).fill('INV-184');
      }
      if (type === 'proforma') {
        const expiry = page.getByLabel('پایان اعتبار پیش‌فاکتور', { exact: true });
        await expiry.fill('2026-03-20');
        await next();
        await expect(page.getByRole('alert').filter({ hasText: 'پایان اعتبار' })).toBeVisible();
        expect(await ledger()).toEqual([]);
        await expiry.fill('2026-03-28');
        await page.getByLabel('شرایط تحویل', { exact: true }).fill('دفتر فروش');
        await page.getByLabel('شرایط پرداخت', { exact: true }).fill('در محل');
      }
      await next();
      const label = type === 'receipt' ? 'مبلغ دریافت‌شده' : 'مبلغ قابل پرداخت';
      const preview = page.frameLocator('iframe[title="پیش‌نمایش سند"]').locator('body');
      await expect(preview).toContainText(label);
      if (type === 'proforma') {
        await expect(preview).toContainText('دفتر فروش');
        await expect(preview).toContainText('در محل');
      }
      await page.getByRole('button', { name: 'تأیید و دانلود', exact: true }).click();
      await page.getByLabel('تأیید سلب مسئولیت').check();
      for (const width of [320, 360, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark']) {
          await page.evaluate((mode) => {
            document.documentElement.setAttribute('data-theme', mode);
            document.documentElement.classList.toggle('dark', mode === 'dark');
          }, theme);
          await expect(page.getByRole('button', { name: 'دانلود PDF', exact: true })).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          ).toBe(true);
        }
      }
      const expected = [{ product: 'business', status: 'confirmed', credit_cost: 1 }];
      for (const format of ['PDF', 'Word']) {
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: `دانلود ${format}`, exact: true }).click(),
        ]);
        const path = info.outputPath(type + (format === 'PDF' ? '.pdf' : '.docx'));
        await file.saveAs(path);
        const data = readFileSync(path);
        if (format === 'PDF') {
          expect((await PDFDocument.load(data)).getPageCount()).toBeGreaterThan(0);
          const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
          const pdf = await getDocument({ data: Uint8Array.from(data), useSystemFonts: false })
            .promise;
          try {
            const parts: string[] = [];
            for (let i = 1; i <= pdf.numPages; i++) {
              const content = await (await pdf.getPage(i)).getTextContent();
              parts.push(...content.items.flatMap((it) => ('str' in it ? [it.str] : [])));
            }
            const result = parts.join(' ');
            expect(result).toContain(marker);
            expect(result).not.toContain('text rendering skipped');
            expect(result).toContain('۷۵۰,۰۰۰');
            if (type === 'receipt') expect(result).toContain('REF-381');
            if (type === 'proforma') {
              expect(result).toContain('دفتر فروش');
              expect(result).toContain('در محل');
            }
          } finally {
            await pdf.destroy();
          }
        } else {
          const xml = await (await JSZip.loadAsync(data, { checkCRC32: true }))
            .file('word/document.xml')
            ?.async('string');
          const text = await page.evaluate((raw) => {
            const doc = new DOMParser().parseFromString(raw, 'application/xml');
            if (doc.querySelector('parsererror')) throw Error('invalid DOCX XML');
            return Array.from(
              doc.getElementsByTagNameNS(
                'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
                't',
              ),
              (node) => node.textContent,
            ).join('');
          }, xml ?? '');
          for (const part of [
            marker,
            label,
            '۱۴۰۵/۰۱/۰۱',
            '۷۵۰,۰۰۰ تومان',
            'sender@example.invalid',
            ...{
              receipt: ['REF-381', 'INV-184', 'پرداخت نقدی'],
              proforma: ['۱۴۰۵/۰۱/۰۸', 'دفتر فروش', 'در محل'],
              invoice: [],
            }[type],
          ])
            expect(text).toContain(part);
        }
        await expect.poll(ledger).toEqual(expected);
        await page.setViewportSize({ width: 320, height: 900 });
      }
      expect(sent).toEqual([]);
      expect(requestKeys).toEqual(['product', 'product']);
    });
  });
}
