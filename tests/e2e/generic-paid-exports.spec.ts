import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import {
  rentalLeaseTemplate,
  constructionContractorTemplate,
} from '@/lib/contract-tools/templates';
import { DISCLAIMER, DRAFT_WATERMARK } from '@/lib/contract-tools/types';
import { WATERMARK_TEXT, DEFAULT_CONFIG } from '@/lib/persian-writing/types';
import type { ContractField } from '@/lib/contract-tools/types';

test.use({ serviceWorkers: 'block' });
const variants = [
  ['rental-lease', 'lease-agreement', rentalLeaseTemplate],
  ['construction-contractor', 'construction-contractor', constructionContractorTemplate],
] as const;
const MARKER = 'ASDEV-SYNTHETIC';
type Variant = (typeof variants)[number];

async function fixtureRoutes(page: Page, premium: boolean, deny = false, failFont = false) {
  const requests: Record<string, unknown>[] = [];
  const transferred: string[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return route.abort();
    if ((route.request().postData() ?? '').includes(MARKER)) transferred.push(url.pathname);
    await route.continue();
  });
  await page.route('**/api/subscription/status', (route) =>
    route.fulfill({
      json: {
        subscription: premium ? { active: true, planId: 'basic' } : null,
        usage: { isPremium: premium },
      },
    }),
  );
  await page.route('**/api/export/token', (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    if (JSON.stringify(body).includes(MARKER)) transferred.push('/api/export/token');
    return route.fulfill({
      status: deny ? 409 : 200,
      json: deny
        ? { ok: false, error: 'fixture denied' }
        : { ok: true, token: 'fixture-token', reservationId: 'fixture-reservation' },
    });
  });
  if (failFont)
    await page.route('**/fonts/Vazirmatn-*.ttf', (route) => route.fulfill({ status: 404 }));
  return { requests, transferred };
}

function valueFor(field: ContractField) {
  if (field.id.endsWith('nationalId')) return '0012345678';
  if (field.id.endsWith('phone')) return '09000000000';
  if (field.id.toLowerCase().includes('postalcode')) return '1234567890';
  if (field.type === 'date') return field.id === 'endDate' ? '2027-12-25' : '2026-12-25';
  if (field.id === 'paymentDay') return '۵';
  if (field.id.includes('Amount') || field.id.includes('Rent') || field.id.endsWith('area'))
    return '123456';
  return `متن نمونه ${MARKER}`;
}
async function fillFields(page: Page, fields: ContractField[]) {
  for (const field of fields.filter((f) => f.required)) {
    const input = page.locator(`[id="${field.id}"]`);
    if ((await input.count()) !== 1) throw new Error(`Missing fixture field ${field.id}`);
    if (field.type === 'select') {
      expect(field.options?.length).toBeGreaterThan(0);
      await input.selectOption(field.options?.[0] ?? '');
    } else await input.fill(valueFor(field));
  }
}
async function prepareContract(
  page: Page,
  variant: Variant,
  premium: boolean,
  deny = false,
  failFont = false,
) {
  const evidence = await fixtureRoutes(page, premium, deny, failFont);
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/subscription/status',
  );
  await page.goto(`/contract-tools/${variant[0]}`);
  await response;
  const partyGroups = ['landlord', 'tenant', 'client', 'contractor'];
  await fillFields(
    page,
    variant[2].fields.filter((f) => partyGroups.includes(f.group)),
  );
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await fillFields(
    page,
    variant[2].fields.filter((f) => !partyGroups.includes(f.group)),
  );
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await expect(page.getByLabel('پیش‌نمایش قرارداد')).toContainText(MARKER);
  await page.getByRole('button', { name: 'تأیید و دانلود' }).click();
  await expect(page.getByRole('button', { name: /PDF تمیز/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }).check();
  return evidence;
}
async function saveDownload(page: Page, button: RegExp, info: TestInfo, filename: string) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  const path = info.outputPath(filename);
  await download.saveAs(path);
  return readFileSync(path);
}
async function pdfText(bytes: Buffer) {
  expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const reader = await getDocument({ data: Uint8Array.from(bytes), useSystemFonts: false }).promise;
  try {
    const text: string[] = [];
    for (let i = 1; i <= reader.numPages; i++) {
      const result = await (await reader.getPage(i)).getTextContent();
      text.push(...result.items.flatMap((item) => ('str' in item ? [item.str] : [])));
    }
    return text.join(' ');
  } finally {
    await reader.destroy();
  }
}
async function docxXml(bytes: Buffer) {
  return (await JSZip.loadAsync(bytes)).file('word/document.xml')?.async('string');
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  for (const variant of variants) {
    test(`${variant[0]} paid actual RTL files (${viewport.width}px)`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      const evidence = await prepareContract(page, variant, true);
      const pdf = await saveDownload(page, /PDF تمیز/, info, 'paid.pdf');
      const text = await pdfText(pdf);
      expect(text).toContain(MARKER);
      expect(text).toContain('نمونه');
      expect(text).not.toContain('text rendering skipped');
      expect(text.replace(/\u200c/g, '')).not.toMatch(/پیشنویس\s*\/\s*غیرنهایی/);
      const xml = await docxXml(await saveDownload(page, /Word/, info, 'paid.docx'));
      expect(xml).toContain(MARKER);
      expect(xml).toContain(DISCLAIMER);
      expect(xml).not.toContain(DRAFT_WATERMARK);
      expect(xml).toMatch(/<w:bidi(?:\s[^>]*)?\/>/);
      await expect
        .poll(() => evidence.requests)
        .toEqual([
          { product: variant[1] },
          { reservationId: 'fixture-reservation', action: 'confirm' },
          { product: variant[1] },
          { reservationId: 'fixture-reservation', action: 'confirm' },
        ]);
      expect(evidence.transferred).toEqual([]);
    });
  }
  test(`writing paid real TXT/DOCX (${viewport.width}px)`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    const evidence = await fixtureRoutes(page, true);
    await page.goto('/writing-tools/persian-writing-studio');
    await page.locator('#persian-input').fill(`متن نمونه ك ي ${MARKER}\nخط دوم`);
    await page.getByRole('button', { name: /تحلیل و پاک‌سازی/ }).click();
    const txt = await saveDownload(page, /دانلود TXT بدون واترمارک/, info, 'writing.txt');
    expect(txt.toString('utf8')).toContain(MARKER);
    expect(txt.toString('utf8')).not.toContain(WATERMARK_TEXT);
    const xml = await docxXml(
      await saveDownload(page, /دانلود Word بدون واترمارک/, info, 'writing.docx'),
    );
    expect(xml).toContain(MARKER);
    expect(xml).toContain('خط دوم');
    expect(xml).toMatch(/<w:bidi(?:\s[^>]*)?\/>/);
    expect(xml).not.toContain(WATERMARK_TEXT);
    await expect
      .poll(() => evidence.requests)
      .toEqual([
        { product: 'writing' },
        { reservationId: 'fixture-reservation', action: 'confirm' },
        { product: 'writing' },
        { reservationId: 'fixture-reservation', action: 'confirm' },
      ]);
    expect(evidence.transferred).toEqual([]);
  });
}

for (const variant of variants) {
  test(`${variant[0]} free real draft TXT and PDF with watermark; no paid token`, async ({
    page,
  }, info) => {
    const evidence = await prepareContract(page, variant, false);
    const txt = await saveDownload(page, /فایل متنی/, info, 'draft.txt');
    expect(txt.toString('utf8')).toContain(DRAFT_WATERMARK);
    expect(txt.toString('utf8')).toContain(MARKER);
    const pdf = await saveDownload(page, /PDF با واترمارک/, info, 'draft.pdf');
    const text = await pdfText(pdf);
    expect(text).toContain(MARKER);
    // Text extraction may omit ZWNJ; verify the full standalone watermark on every page.
    expect(text.replace(/\u200c/g, '').match(/پیشنویس\s*\/\s*غیرنهایی/g)?.length).toBe(
      (await PDFDocument.load(pdf)).getPageCount(),
    );
    expect(text).not.toContain('text rendering skipped');
    expect(evidence.requests).toEqual([]);
    expect(evidence.transferred).toEqual([]);
  });
}

test('writing free draft and restored strict mode cannot bypass free policy', async ({
  page,
}, info) => {
  const evidence = await fixtureRoutes(page, false);
  await page.addInitScript(
    ({ config, marker }) =>
      localStorage.setItem(
        'persian-tools.writing-drafts.v1',
        JSON.stringify([
          {
            id: 'synthetic',
            createdAt: '2026-12-01',
            updatedAt: '2026-12-01',
            originalText: `متن نمونه ${marker}`,
            config: { ...config, mode: 'strict' },
          },
        ]),
      ),
    { config: DEFAULT_CONFIG, marker: MARKER },
  );
  await page.goto('/writing-tools/persian-writing-studio');
  await expect(page.getByRole('button', { name: /تحلیل و پاک‌سازی/ })).toBeDisabled();
  await page.getByRole('button', { name: 'استاندارد' }).click();
  await page.getByRole('button', { name: /تحلیل و پاک‌سازی/ }).click();
  const txt = await saveDownload(page, /دانلود TXT با واترمارک/, info, 'free.txt');
  expect(txt.toString('utf8')).toContain(WATERMARK_TEXT);
  expect(txt.toString('utf8')).toContain(MARKER);
  expect(evidence.requests).toEqual([]);
  expect(evidence.transferred).toEqual([]);
});

test('contract denied token blocks clean output', async ({ page }) => {
  const evidence = await prepareContract(page, variants[1], true, true);
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole('button', { name: /PDF تمیز/ }).click();
  await expect.poll(() => evidence.requests).toEqual([{ product: 'construction-contractor' }]);
  await expect(page.getByRole('alert').filter({ hasText: 'fixture denied' })).toBeVisible();
  expect(downloads).toEqual([]);
});

test('contract failed rendering cancels paid reservation, does not download', async ({ page }) => {
  const evidence = await prepareContract(page, variants[0], true, false, true);
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole('button', { name: /PDF تمیز/ }).click();
  await expect
    .poll(() => evidence.requests)
    .toEqual([
      { product: 'lease-agreement' },
      { reservationId: 'fixture-reservation', action: 'cancel' },
    ]);
  expect(downloads).toEqual([]);
});

test('writing paid failure cancels clipboard reservation', async ({ page }) => {
  const evidence = await fixtureRoutes(page, true);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('fixture blocked clipboard');
        },
      },
      configurable: true,
    });
    document.execCommand = () => false;
  });
  await page.goto('/writing-tools/persian-writing-studio');
  await page.locator('#persian-input').fill(`متن نمونه ${MARKER}`);
  await page.getByRole('button', { name: /تحلیل و پاک‌سازی/ }).click();
  await page.getByRole('button', { name: /کپی بدون واترمارک/ }).click();
  await expect
    .poll(() => evidence.requests)
    .toEqual([{ product: 'writing' }, { reservationId: 'fixture-reservation', action: 'cancel' }]);
  expect(evidence.transferred).toEqual([]);
});

test('writing clean copy confirms only after successful clipboard write', async ({ page }) => {
  const evidence = await fixtureRoutes(page, true);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          sessionStorage.setItem('fixture-clipboard', text);
        },
      },
      configurable: true,
    });
  });
  await page.goto('/writing-tools/persian-writing-studio');
  await page.locator('#persian-input').fill(`متن نمونه ${MARKER}`);
  await page.getByRole('button', { name: /تحلیل و پاک‌سازی/ }).click();
  await page.getByRole('button', { name: /کپی بدون واترمارک/ }).click();
  await expect
    .poll(() => evidence.requests)
    .toEqual([{ product: 'writing' }, { reservationId: 'fixture-reservation', action: 'confirm' }]);
  const copied = await page.evaluate(() => sessionStorage.getItem('fixture-clipboard'));
  expect(copied).toContain(MARKER);
  expect(copied).not.toContain(WATERMARK_TEXT);
  expect(evidence.transferred).toEqual([]);
});
