import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { createInvoiceFont, finishInvoiceFonts } from '@/lib/invoice-tools/rtl-pdf';

const sentences = ['این یک آزمون فارسی است.', 'شماره پرونده: ۱۲۳۴۵', 'English QA 123'];
const cases = [
  ['/pdf-tools/extract/extract-text', 'استخراج متن', 'دانلود TXT'],
  ['/pdf-tools/convert/pdf-to-text', 'تبدیل به متن', 'دانلود TXT'],
  ['/pdf-tools/convert/pdf-to-word', 'تبدیل به Word', 'دانلود فایل Word'],
] as const;

async function buildFixture() {
  const doc = await PDFDocument.create();
  const font = await createInvoiceFont(doc, readFileSync('public/fonts/Vazirmatn-Regular.ttf'));
  const page = doc.addPage([600, 800]);
  for (const [index, sentence] of sentences.entries()) {
    font.draw(page, sentence, { right: 550, y: 740 - index * 36, size: 20 });
  }
  await finishInvoiceFonts(doc, [font]);
  return Buffer.from(await doc.save());
}

test('Persian PDF preserves words, identifiers and lines in three download workflows', async ({
  page,
  context,
}, info) => {
  test.setTimeout(100000);
  const localAudit = process.env['PT_PDF_USE_LOCAL_AUDIT'] === '1';
  const file = localAudit
    ? readFileSync('reports/live-verification/pdf-audit-source/persian.pdf')
    : await buildFixture();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await checkDownloads(page, info, file, sentences);
});

test('printed Persian glyphs preserve joining controls, mixed runs and decimal digits', async ({
  page,
  context,
  browserName,
}, info) => {
  test.skip(browserName !== 'chromium', 'Printing a real page as PDF requires Chromium');
  test.setTimeout(100000);
  const expected = [
    ...sentences,
    'قیمت: ۳۲٬۰۰۰ تومان',
    'کد پیگیری AB-123 و شماره ۴۵۶',
    'نیم‌فاصله و روزهای سه‌شنبه',
    'نسخه ۲٫۵، سفارش ۴۵/۶۷',
  ];
  const font = readFileSync('public/fonts/Vazirmatn-Regular.ttf').toString('base64');
  await page.setContent(`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8">
    <style>@font-face{font-family:Vazirmatn;src:url(data:font/ttf;base64,${font})}
    p{font-size:20px;font-family:Vazirmatn;margin:16px}</style>
    ${expected.map((line) => `<p dir="auto">${line}</p>`).join('')}</html>`);
  await page.evaluate(() => document.fonts.ready);
  const file = await page.pdf({ format: 'A4', printBackground: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await checkDownloads(page, info, file, expected);
});

async function checkDownloads(page: Page, info: TestInfo, file: Buffer, expected: string[]) {
  for (const [route, button, downloadLabel] of cases) {
    await page.goto(route);
    const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
    if (await consent.isVisible()) await consent.click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'persian-synthetic.pdf',
      mimeType: 'application/pdf',
      buffer: file,
    });
    const convert = page.getByRole('button', { name: button, exact: true });
    for (const width of [320, 360, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(convert).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
      }
    }
    await convert.click();
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.getByRole('link', { name: downloadLabel, exact: true }).click(),
    ]);
    const isWord = downloadLabel.includes('Word');
    const saved = info.outputPath(route.split('/').at(-1) + (isWord ? '.docx' : '.txt'));
    await download.saveAs(saved);
    const bytes = readFileSync(saved);
    if (isWord) {
      const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')?.async('string');
      const paragraphs = await page.evaluate((raw) => {
        const doc = new DOMParser().parseFromString(raw, 'application/xml');
        if (doc.querySelector('parsererror')) throw new Error('Invalid DOCX XML');
        const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
        return Array.from(doc.getElementsByTagNameNS(ns, 'p'), (p) =>
          Array.from(p.getElementsByTagNameNS(ns, 't'), (r) => r.textContent).join(''),
        );
      }, xml ?? '');
      expect(paragraphs).toEqual(expected);
    } else {
      const normalized = bytes.toString('utf8').trim();
      expect(normalized.endsWith(expected.join('\n'))).toBe(true);
      await page.getByRole('button', { name: 'کپی', exact: true }).click();
      await expect
        .poll(() =>
          page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n')),
        )
        .toBe(normalized);
    }
  }
}
