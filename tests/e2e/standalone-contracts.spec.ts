import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { fillStandalone, samples } from './support/standalone-contracts';
import { creditDatabase, withLocalCreditAccount } from './support/local-credit-account';
import { contractMarker } from '../fixtures/contract-samples';

test.use({ serviceWorkers: 'block', timezoneId: 'America/Los_Angeles' });
if (creditDatabase) test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function save(page: Page, info: TestInfo, format: string, filename: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 25000 }),
    page.getByRole('button', { name: `دانلود ${format}`, exact: true }).click(),
  ]);
  const path = info.outputPath(filename);
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`\\.${filename.split('.').at(-1)}$`, 'i'),
  );
  await download.saveAs(path);
  return readFileSync(path);
}

async function prepare(page: Page, sample: (typeof samples)[number]) {
  const requests: string[] = [];
  const errors: string[] = [];
  const permits: string[] = [];
  page.on('pageerror', (error) => errors.push(error.name));
  page.on('request', (req) => {
    const route = new URL(req.url()).pathname;
    const payload = req.postData() ?? '';
    if (payload.includes(contractMarker) || req.url().includes(contractMarker))
      requests.push(route);
    if (route === '/api/export/token' && req.method() === 'POST')
      permits.push(Object.keys(req.postDataJSON()).sort().join(','));
  });
  await page.setViewportSize({ width: 320, height: 900 });
  const ready = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/subscription/status',
  );
  await page.goto(`/contract-tools/${sample[0]}`);
  await ready;
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await fillStandalone(page, sample);
  expect(permits).toEqual([]);
  return { requests, errors, permits };
}

for (const sample of samples) {
  const [product, , , , expected] = sample;
  test(`${product} rejects inconsistent data and exports a real free HTML draft`, async ({
    page,
  }, info) => {
    test.setTimeout(75000);
    const evidence = await prepare(page, sample);
    await expect(page.getByRole('button', { name: 'دانلود PDF', exact: true })).toHaveCount(0);
    const html = (await save(page, info, 'HTML', 'guest.html')).toString('utf8');
    expect(html).toContain(contractMarker);
    expect(html).toContain(expected);
    expect(html).toContain('۱۴۰۶/۱/۱۲');
    expect(html).toContain('class="watermark"');
    expect(html).not.toContain('text rendering skipped');
    expect(evidence).toEqual({ requests: [], errors: [], permits: [] });
  });
}

test.describe('standalone clean downloads on disposable PostgreSQL accounts', () => {
  test.skip(!creditDatabase, 'Requires the isolated loopback credit fixture');
  for (const sample of samples) {
    const [product, , , , expected] = sample;
    test(`${product} PDF and DOCX debit two credits once across mobile and desktop widths`, async ({
      page,
      baseURL,
    }, info) => {
      test.setTimeout(180000);
      await withLocalCreditAccount(page, baseURL, async (ledger) => {
        const evidence = await prepare(page, sample);
        await expect.poll(ledger).toEqual([]);
        const settled = [{ product, credit_cost: 2, status: 'confirmed' }];
        for (const width of [320, 360, 390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          for (const theme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme: theme });
            await page.evaluate((mode) => {
              document.documentElement.setAttribute('data-theme', mode);
              document.documentElement.classList.toggle('dark', mode === 'dark');
            }, theme);
            await expect(
              page.getByRole('button', { name: 'دانلود PDF', exact: true }),
            ).toBeVisible();
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            ).toBe(true);
            await page
              .getByRole('button', { name: 'دانلود Word', exact: true })
              .scrollIntoViewIfNeeded();
            await page.screenshot({ path: info.outputPath(`view-${width}-${theme}.png`) });
          }
          if (width !== 320 && width !== 1440) continue;
          const pdf = await save(page, info, 'PDF', `contract-${width}.pdf`);
          await expect.poll(ledger).toEqual(settled);
          expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(0);
          const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
          const file = await getDocument({ data: Uint8Array.from(pdf), useSystemFonts: false })
            .promise;
          try {
            const lines: string[] = [];
            for (let i = 1; i <= file.numPages; i++) {
              const result = await (await file.getPage(i)).getTextContent();
              lines.push(...result.items.flatMap((item) => ('str' in item ? [item.str] : [])));
            }
            const text = lines.join(' ');
            expect(text).toContain(contractMarker);
            expect(text).not.toContain('text rendering skipped');
            expect(text).not.toContain('PersianToolbox');
          } finally {
            await file.destroy();
          }
          const bytes = await save(page, info, 'Word', `contract-${width}.docx`);
          const xml = await (await JSZip.loadAsync(bytes))
            .file('word/document.xml')
            ?.async('string');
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
          expect(text).toContain(contractMarker);
          expect(text).toContain('۱۴۰۶/۱/۱۲');
          expect(text).toContain(expected);
          expect(text).not.toContain('PersianToolbox');
          await expect.poll(ledger).toEqual(settled);
        }
        expect(evidence).toEqual({ requests: [], errors: [], permits: Array(4).fill('product') });
        await page.goto('/account');
        const panel = page.getByRole('region', { name: 'اعتبار خروجی' });
        await expect(panel.getByText('۱ از ۳ اعتبار')).toBeVisible();
        await expect(panel.getByText('۱ از ۳ خروجی')).toBeVisible();
      });
    });
  }
});
