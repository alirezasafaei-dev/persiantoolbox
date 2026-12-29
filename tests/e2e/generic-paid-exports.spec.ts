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
import { ANALYTICS_CONSENT_KEY } from '@/shared/consent/analyticsConsent';
import { creditDatabase, withLocalCreditAccount } from './support/local-credit-account';

test.use({ serviceWorkers: 'block' });
if (creditDatabase) {
  test.use({ trace: 'off', screenshot: 'off', video: 'off' });
}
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
  if (field.id.endsWith('nationalId'))
    return /^(landlord|client)\./.test(field.id) ? '۰۰۱۲۳۴۵۶۷۹' : '0098765434';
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
    if (field.id === 'paymentStructure') {
      await expect(input).toHaveAccessibleName('ساختار پرداخت');
      await input.getByRole('button', { name: 'افزودن قسط' }).click();
      await input.getByLabel('مرحله قسط ۱').fill('اجرای سازه');
      await input.getByLabel('مبلغ قسط ۱ (تومان)').fill('۳۴۵۶');
      await input.getByLabel('موعد پرداخت مانده').fill('تحویل نهایی');
    } else if (field.type === 'select') {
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
  await enterContract(page, variant);
  expect(evidence.requests).toEqual([]);
  return evidence;
}

async function advanceToClauses(page: Page, variant: Variant) {
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/subscription/status',
  );
  await page.goto(`/contract-tools/${variant[0]}`);
  await response;
  // Account-based journeys have already declined. A fresh visitor must be able to
  // decline via the banner before interacting with the export controls.
  const consent = () => page.evaluate((key) => localStorage.getItem(key), ANALYTICS_CONSENT_KEY);
  if ((await consent()) === null) {
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  }
  await expect(page.getByRole('dialog', { name: 'cookie consent' })).toBeHidden();
  expect(JSON.parse((await consent()) ?? 'null')).toMatchObject({
    analytics_storage: false,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  });
  const partyGroups = ['landlord', 'tenant', 'client', 'contractor'];
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  const firstField = page.locator('[aria-invalid="true"]').first();
  await expect(firstField).toBeFocused();
  await expect(page.getByRole('heading', { name: 'اطلاعات طرفین قرارداد' })).toBeVisible();
  await fillFields(
    page,
    variant[2].fields.filter((f) => partyGroups.includes(f.group)),
  );
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await expect(page.getByRole('heading', { name: 'جزئیات قرارداد', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await expect(page.locator('[aria-invalid="true"]').first()).toBeFocused();
  await fillFields(
    page,
    variant[2].fields.filter((f) => !partyGroups.includes(f.group)),
  );
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
}

async function enterContract(page: Page, variant: Variant) {
  await advanceToClauses(page, variant);
  const heading = page.getByRole('heading', { name: 'بندهای قرارداد', exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      heading.evaluate((node) => {
        const { top } = node.getBoundingClientRect();
        const header = document.querySelector('header[role="banner"]');
        return top >= (header?.getBoundingClientRect().bottom ?? 0);
      }),
    )
    .toBe(true);
  const rental = variant[0] === 'rental-lease';
  const clause = rental ? 'optional-storage' : 'construction-warranty';
  const title = variant[2].optionalClauses.find((item) => item.id === clause)?.title;
  if (!title) throw new Error('Expected optional clause');
  const option = page.getByRole('checkbox', { name: title, exact: true });
  await option.check();
  await expect(option).toBeChecked();
  await expect(option).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  const detail = page.locator(rental ? '#storageArea' : '#warrantyMonths');
  await expect(detail).toBeFocused();
  await detail.fill(rental ? '۱۲٫۵' : '۱۸');
  await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await expect(page.getByLabel('پیش‌نمایش قرارداد')).toContainText(MARKER);
  if (!rental) {
    await expect(page.getByLabel('پیش‌نمایش قرارداد')).toContainText('اجرای سازه: ۳۴۵۶ تومان');
    await expect(page.getByLabel('پیش‌نمایش قرارداد')).toContainText('تحویل نهایی: ۱۲۰۰۰۰ تومان');
  }
  await expect(page.getByLabel('پیش‌نمایش قرارداد')).toContainText(
    rental ? '۱۲٫۵ متر مربع' : '۱۸ ماه',
  );
  await page.getByRole('button', { name: 'تأیید و دانلود' }).click();
  await expect(page.getByRole('button', { name: /PDF تمیز/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }).check();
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

test.describe('contracts on a disposable account', () => {
  test.skip(!creditDatabase, 'Only runs with the isolated local PostgreSQL credit fixture.');
  for (const variant of variants) {
    test(`${variant[0]} local PostgreSQL settles PDF, Word and writing for 2 + 1`, async ({
      page,
      baseURL,
    }, info) => {
      test.setTimeout(150_000);
      await withLocalCreditAccount(page, baseURL, async (ledger) => {
        const leaked: string[] = [];
        const permits: string[] = [];
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.name));
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;
          if ((request.postData() ?? '').includes(MARKER) || request.url().includes(MARKER))
            leaked.push(path);
          if (request.method() === 'POST' && path === '/api/export/token') {
            permits.push(Object.keys(request.postDataJSON()).sort().join(','));
          }
        });
        await page.goto('/account');
        await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
        await enterContract(page, variant);
        const expected = [{ product: variant[1], credit_cost: 2, status: 'confirmed' }];
        await expect.poll(ledger).toEqual([]);
        for (const width of [320, 360, 390, 1440]) {
          for (const theme of ['light', 'dark'] as const) {
            await page.setViewportSize({ width, height: 900 });
            await page.emulateMedia({ colorScheme: theme });
            await page.evaluate((mode) => {
              document.documentElement.setAttribute('data-theme', mode);
              document.documentElement.classList.toggle('dark', mode === 'dark');
            }, theme);
            await expect(page.getByRole('button', { name: /PDF تمیز/ })).toBeVisible();
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            ).toBe(true);
            await page.getByRole('heading', { name: 'دانلود خروجی' }).scrollIntoViewIfNeeded();
            await page.screenshot({ path: info.outputPath(`output-${width}-${theme}.png`) });
          }
          if (width === 320 || width === 1440) {
            const pdf = await saveDownload(page, /PDF تمیز/, info, `contract-${width}.pdf`);
            await expect.poll(ledger).toEqual(expected);
            const text = await pdfText(pdf);
            expect(text).toContain(MARKER);
            expect(text).not.toContain('text rendering skipped');
            const xml = await docxXml(
              await saveDownload(page, /Word/, info, `contract-${width}.docx`),
            );
            expect(xml).toContain(MARKER);
            const inlineText = await page.evaluate((source) => {
              const document = new DOMParser().parseFromString(source, 'application/xml');
              if (document.querySelector('parsererror')) throw new Error('Invalid Word XML');
              const runs = document.getElementsByTagNameNS(
                'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
                't',
              );
              return Array.from(runs, (run) => run.textContent).join('');
            }, xml ?? '');
            expect(inlineText).toContain(
              variant[0] === 'rental-lease' ? '۱۲٫۵ متر مربع' : '۱۸ ماه',
            );
            expect(inlineText).toContain('۲۰۲۶-۱۲-۲۵ (میلادی)');
            expect(xml).not.toContain(DRAFT_WATERMARK);
            await expect.poll(ledger).toEqual(expected);
          }
        }
        await page.getByRole('button', { name: 'ذخیره پیش‌نویس روی این دستگاه' }).click();
        await page.goto('/writing-tools/persian-writing-studio');
        await page.locator('#persian-input').fill(`متن نمونه ${MARKER}`);
        await page.getByRole('button', { name: /تحلیل و پاک‌سازی/ }).click();
        const writing = await saveDownload(page, /دانلود TXT بدون واترمارک/, info, 'writing.txt');
        expect(writing.toString('utf8')).toContain(MARKER);
        await expect
          .poll(ledger)
          .toEqual([...expected, { product: 'writing', credit_cost: 1, status: 'confirmed' }]);
        await page.goto('/account');
        const panel = page.getByRole('region', { name: 'اعتبار خروجی' });
        await expect(panel.getByText('۰ از ۳ اعتبار')).toBeVisible();
        await expect(panel.getByText('۲ از ۳ خروجی')).toBeVisible();
        expect(permits).toEqual(Array(5).fill('product'));
        expect(leaked).toEqual([]);
        expect(errors).toEqual([]);
      });
    });
  }
});

for (const variant of variants) {
  test(`${variant[0]} saves only by choice and updates and deletes the same local draft`, async ({
    page,
  }) => {
    const evidence = await fixtureRoutes(page, false);
    await page.goto(`/contract-tools/${variant[0]}`);
    const field = page.locator(`[id="${variant[2].fields[0]?.id}"]`);
    const key = `persian-tools.contract-drafts.v1.${variant[0]}`;
    const storage = () => page.evaluate((name) => localStorage.getItem(name), key);
    const save = page.getByRole('button', { name: 'ذخیره پیش‌نویس روی این دستگاه' });
    await field.fill(MARKER);
    await expect(save).toBeEnabled();
    expect(await storage()).toBeNull();
    await save.click();
    await expect(save).toBeDisabled();
    const original = JSON.parse((await storage()) ?? '[]');
    expect(original).toHaveLength(1);
    await page.reload();
    await page.getByText(/بازیابی یا حذف پیش‌نویس‌های/).click();
    await page.getByRole('button', { name: 'بارگذاری', exact: true }).click();
    await expect(field).toHaveValue(MARKER);
    await field.fill(`${MARKER}-changed`);
    await save.click();
    await expect(save).toBeDisabled();
    const updated = JSON.parse((await storage()) ?? '[]');
    expect(updated).toHaveLength(1);
    expect(updated[0].id).toBe(original[0].id);
    expect(Object.values(updated[0].inputs)).toContain(`${MARKER}-changed`);
    await page.getByText(/بازیابی یا حذف پیش‌نویس‌های/).click();
    const remove = page.getByRole('button', { name: 'حذف', exact: true });
    await remove.click();
    await page.getByRole('button', { name: 'انصراف', exact: true }).waitFor();
    await remove.click();
    await expect.poll(storage).toBeNull();
    await page.reload();
    await expect(field).toHaveValue('');
    await expect(page.getByText(/بازیابی یا حذف پیش‌نویس‌های/)).toHaveCount(0);
    expect(evidence.requests).toEqual([]);
    expect(evidence.transferred).toEqual([]);
  });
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

test('contract next step remains reachable while consent is unanswered', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const evidence = await fixtureRoutes(page, true);
  const [slug, , template] = variants[0];
  await page.goto(`/contract-tools/${slug}`);
  const banner = page.getByRole('dialog', { name: 'cookie consent' });
  await expect(banner).toBeVisible();
  const next = page.getByRole('button', { name: 'مرحله بعد' });
  await next.press('Enter');
  await expect(page.locator('[aria-invalid="true"]').first()).toBeFocused();
  await fillFields(
    page,
    template.fields.filter((field) => ['landlord', 'tenant'].includes(field.group)),
  );
  await next.focus();
  await expect(next).toBeFocused();
  await expect
    .poll(async () => {
      const [control, dialog] = await Promise.all([next.boundingBox(), banner.boundingBox()]);
      return !!control && !!dialog && control.y >= 0 && control.y + control.height <= dialog.y;
    })
    .toBe(true);
  await next.click();
  await expect(page.getByRole('heading', { name: 'جزئیات قرارداد', exact: true })).toBeFocused();
  await expect(banner).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), ANALYTICS_CONSENT_KEY)).toBeNull();
  expect(evidence.requests).toEqual([]);
  expect(evidence.transferred).toEqual([]);
});

test('contract heading stays clear of the sticky header after a late scroll adjustment', async ({
  page,
}) => {
  const evidence = await fixtureRoutes(page, true, false, true);
  await page.setViewportSize({ width: 1280, height: 720 });
  // Replay the 27px adjustment recorded between the focus and the settled frame in Chromium.
  await page.addInitScript(() => {
    document.addEventListener('focusin', function adjust(event) {
      const heading = event.target;
      if (!(heading instanceof HTMLHeadingElement) || heading.textContent !== 'بندهای قرارداد') {
        return;
      }
      document.removeEventListener('focusin', adjust);
      requestAnimationFrame(() => {
        const before = scrollY;
        window.scrollBy({ top: 27, behavior: 'instant' });
        heading.dataset['adjustment'] = String(scrollY - before);
      });
    });
  });
  await advanceToClauses(page, variants[0]);
  const heading = page.getByRole('heading', { name: 'بندهای قرارداد', exact: true });
  await expect(heading).toHaveAttribute('data-adjustment', '27');
  await expect(heading).toBeFocused();
  await expect
    .poll(() =>
      heading.evaluate((node) => {
        const header = document.querySelector('header[role="banner"]');
        return (
          !!header && node.getBoundingClientRect().top >= header.getBoundingClientRect().bottom
        );
      }),
    )
    .toBe(true);
  await expect(heading).toBeInViewport({ ratio: 1 });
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
