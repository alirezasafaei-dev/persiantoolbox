import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { creditDatabase, withLocalCreditAccount } from './support/local-credit-account';

test.use({ serviceWorkers: 'block', timezoneId: 'America/Los_Angeles' });
if (creditDatabase) test.use({ trace: 'off', screenshot: 'off', video: 'off' });

const marker = 'PT-CAREER-2631';
type Field = readonly [name: string, value: string, index?: number];
const certificate: Field[] = [
  ['نام و نام خانوادگی *', marker],
  ['کد ملی', '۰۰۱۲۳۴۵۶۷۹'],
  ['سمت شغلی *', 'کارشناس'],
  ['نام شرکت / کارفرما *', 'شرکت نمونه'],
  ['تاریخ شروع *', '2026-03-21'],
  ['تاریخ پایان *', '2027-04-01'],
  ['آخرین حقوق (ریال)', '۵۰٬۰۰۰٬۰۰۰'],
  ['نام صادرکننده *', 'نمونه'],
  ['سمت صادرکننده *', 'مدیر'],
  ['تاریخ صدور *', '2027-04-02'],
];
const employment: Field[] = [
  ['نام کارفرما *', 'شرکت نمونه'],
  ['کد ملی / شماره ثبت *', '0012345679'],
  ['تلفن *', '09000000000'],
  ['آدرس *', 'نشانی نمونه'],
  ['نام و نام خانوادگی *', marker],
  ['کد ملی *', '۰۰۹۸۷۶۵۴۳۴'],
  ['تلفن *', '09000000001', 1],
  ['آدرس *', 'نشانی ساختگی', 1],
  ['عنوان شغلی *', 'کارشناس'],
  ['محل کار *', 'دفتر مرکزی'],
  ['تاریخ شروع *', '2026-03-21'],
  ['حقوق پایه (ریال) *', '۵۰٬۰۰۰٬۰۰۰'],
  ['نوع بیمه *', 'تأمین اجتماعی'],
  ['ساعت کار روزانه *', '۸'],
  ['روزهای تعطیل هفتگی *', 'جمعه'],
  ['مرخصی سالانه *', '۲۶'],
];
const useCases = [
  {
    product: 'work-certificate',
    fields: certificate,
    corrupt: 'تاریخ صدور *',
    invalid: '2025-01-01',
    good: '2027-04-02',
    cost: 1,
    text: 'ماده ۱۸۷',
  },
  {
    product: 'employment-contract',
    fields: employment,
    corrupt: 'ساعت کار روزانه *',
    invalid: '۹۹',
    good: '۸',
    cost: 2,
    text: 'حقوق پایه',
  },
] as const;

async function download(page: Page, info: TestInfo, button: string, file: string) {
  const [event] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  const path = info.outputPath(file);
  await event.saveAs(path);
  return readFileSync(path);
}

for (const scenario of useCases) {
  test(`${scenario.product} rejects invalid input and settles real PDF and Word once`, async ({
    page,
    baseURL,
  }, info) => {
    test.skip(!creditDatabase, 'Requires the isolated loopback credit fixture');
    test.setTimeout(180000);
    await withLocalCreditAccount(page, baseURL, async (ledger) => {
      const anomalies: string[] = [];
      const payloads: string[] = [];
      page.on('pageerror', (error) => anomalies.push(error.name));
      page.on('request', (req) => {
        if (req.url().includes(marker) || (req.postData() ?? '').includes(marker))
          anomalies.push('document data sent');
        if (new URL(req.url()).pathname === '/api/export/token' && req.method() === 'POST')
          payloads.push(Object.keys(req.postDataJSON()).sort().join(','));
      });
      const premium = page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/subscription/status',
      );
      await page.goto(`/career-tools/${scenario.product}`);
      await premium;
      await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
      for (const [label, value, index = 0] of scenario.fields)
        await page.getByLabel(label, { exact: true }).nth(index).fill(value);
      const invalid = page.getByLabel(scenario.corrupt, { exact: true });
      await invalid.fill(scenario.invalid);
      const tab = page.getByRole('button', { name: 'دانلود', exact: true });
      await tab.click();
      await expect(page.getByRole('alert').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'دانلود PDF', exact: true })).toHaveCount(0);
      expect(payloads).toEqual([]);
      await invalid.fill(scenario.good);
      await tab.click();
      await page.getByLabel('تأیید سلب مسئولیت').check();
      for (const width of [320, 360, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme: theme });
          await page.evaluate((mode) => {
            document.documentElement.setAttribute('data-theme', mode);
            document.documentElement.classList.toggle('dark', mode === 'dark');
          }, theme);
          await expect(
            page.getByRole('button', { name: 'دانلود Word', exact: true }),
          ).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          ).toBe(true);
        }
      }
      const filename = 'career-1440';
      const pdf = await download(page, info, 'دانلود PDF', `${filename}.pdf`);
      expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(0);
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const reader = await getDocument({ data: Uint8Array.from(pdf), useSystemFonts: false })
        .promise;
      try {
        const parts: string[] = [];
        for (let i = 1; i <= reader.numPages; i++) {
          const content = await (await reader.getPage(i)).getTextContent();
          parts.push(...content.items.flatMap((item) => ('str' in item ? [item.str] : [])));
        }
        expect(parts.join(' ')).toContain(marker);
        expect(parts.join(' ')).not.toContain('text rendering skipped');
      } finally {
        await reader.destroy();
      }
      const expected = [
        { product: scenario.product, status: 'confirmed', credit_cost: scenario.cost },
      ];
      await expect.poll(ledger).toEqual(expected);
      await page.setViewportSize({ width: 320, height: 900 });
      const word = await download(page, info, 'دانلود Word', `${filename}.docx`);
      const xml = await (await JSZip.loadAsync(word)).file('word/document.xml')?.async('string');
      const text = await page.evaluate((raw) => {
        const doc = new DOMParser().parseFromString(raw, 'application/xml');
        if (doc.querySelector('parsererror')) throw new Error('Invalid Word XML');
        return Array.from(
          doc.getElementsByTagNameNS(
            'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
            't',
          ),
          (node) => node.textContent,
        ).join('');
      }, xml ?? '');
      expect(text).toContain(marker);
      expect(text).toContain(scenario.text);
      expect(text).toContain('۱۴۰۵/۱/۱');
      await expect.poll(ledger).toEqual(expected);
      expect(anomalies).toEqual([]);
      expect(payloads).toEqual(['product', 'product']);
    });
  });
}
