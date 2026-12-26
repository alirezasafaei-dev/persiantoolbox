import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import sharp from 'sharp';
import type { ResumeDraft } from '@/lib/career-documents/types';

// Synthetic entitlement requests must reach Playwright's route handlers, not a service worker.
test.use({ serviceWorkers: 'block' });

const variants = [
  ['persian-resume', 'resume-fa'],
  ['english-resume', 'resume-en'],
  ['cover-letter', 'cover-letter'],
] as const;

async function prepare(
  page: Page,
  variant: (typeof variants)[number],
  premium: boolean,
  failFont = false,
  denyToken = false,
) {
  const [routeType, documentType] = variant;
  const draft: ResumeDraft = {
    id: 'synthetic',
    documentType,
    templateId: documentType,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    profile: {
      fullName: documentType === 'resume-en' ? 'Sample Applicant' : 'متقاضی نمونه',
      email: 'sample@example.invalid',
      portfolio: 'https://example.invalid/portfolio',
      summary: 'Synthetic summary نمونه',
    },
    experiences: [
      {
        id: 'work',
        company: 'شرکت نمونه',
        position: 'Accountant',
        startDate: '2025-01-01',
        description: 'Accounting sample first\nAccounting sample second',
      },
    ],
    education: [],
    skills: [{ id: 'excel', name: 'Excel' }],
    languages: [],
    projects: [],
    certifications: [],
    coverLetterRecipient: 'مدیر نمونه',
    coverLetterCompany: 'شرکت نمونه',
    coverLetterPosition: 'Accountant',
    coverLetterBody: 'متن اول آزمایشی\nمتن دوم آزمایشی',
  };
  if (premium && documentType !== 'cover-letter') {
    // A generated 32x32 synthetic color swatch, not a person's photograph.
    const swatch = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#3072ac' },
    })
      .png()
      .toBuffer();
    draft.profile.photoDataUrl = `data:image/png;base64,${swatch.toString('base64')}`;
  }
  await page.addInitScript(
    (value) => localStorage.setItem('persian-tools.career-drafts.v1', JSON.stringify([value])),
    draft,
  );
  const requests: Record<string, unknown>[] = [];
  await page.route('**/api/subscription/status', (route) =>
    route.fulfill({
      json: {
        subscription: premium ? { active: true, planId: 'pack-3' } : null,
        usage: { isPremium: premium },
      },
    }),
  );
  await page.route('**/api/export/token', (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      status: denyToken ? 402 : 200,
      json: denyToken
        ? { ok: false, error: 'No credits' }
        : { ok: true, token: 'synthetic', reservationId: 'synthetic-hold' },
    });
  });
  if (failFont)
    await page.route('**/fonts/Vazirmatn-*.ttf', (route) => route.fulfill({ status: 404 }));
  const statusResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/subscription/status',
  );
  await page.goto(`/career-tools/resume-builder?type=${routeType}`);
  expect((await statusResponse).ok()).toBe(true);
  await expect(page.locator('#profile-fullName')).toHaveValue(draft.profile.fullName);
  const count = documentType === 'cover-letter' ? 3 : 9;
  for (let i = 0; i < count; i++) await page.getByRole('button', { name: 'مرحله بعد' }).click();
  await page.getByRole('button', { name: 'تأیید و دانلود' }).click();
  await expect(page.getByRole('button', { name: 'دانلود HTML' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }).check();
  return requests;
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  for (const variant of variants) {
    test(`${variant[0]} paid real files (${viewport.width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize(viewport);
      const requests = await prepare(page, variant, true);
      await expect(page.getByRole('button', { name: 'دانلود PDF' })).toBeVisible();
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: 'دانلود PDF' }).click();
      const download = await downloadEvent;
      expect(await download.failure()).toBeNull();
      expect(download.suggestedFilename()).toBe(`${variant[1]}.pdf`);
      const pdfPath = testInfo.outputPath(`${variant[1]}.pdf`);
      await download.saveAs(pdfPath);
      const pdfBytes = readFileSync(pdfPath);
      expect((await PDFDocument.load(pdfBytes)).getPageCount()).toBeGreaterThan(0);
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const reader = await getDocument({ data: Uint8Array.from(pdfBytes), useSystemFonts: false })
        .promise;
      try {
        const all = [];
        for (let i = 1; i <= reader.numPages; i++) {
          const content = await (await reader.getPage(i)).getTextContent();
          all.push(...content.items.flatMap((item) => ('str' in item ? [item.str] : [])));
        }
        const text = all.join(' ');
        expect(text).toContain('Accountant');
        if (variant[1] === 'cover-letter') {
          expect(text).toContain('آزمایشی');
          expect(text).toContain('دوم');
        } else {
          expect(text).toContain('Excel');
          expect(text).toContain('sample@example.invalid');
          expect(text).toContain('https://example.invalid/portfolio');
        }
      } finally {
        await reader.destroy();
      }
      await expect
        .poll(() => requests)
        .toEqual([{ product: 'career' }, { reservationId: 'synthetic-hold', action: 'confirm' }]);
      const wordEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: 'دانلود Word' }).click();
      const word = await wordEvent;
      expect(await word.failure()).toBeNull();
      const wordPath = testInfo.outputPath(`${variant[1]}.docx`);
      await word.saveAs(wordPath);
      const zip = await JSZip.loadAsync(readFileSync(wordPath));
      const xml = await zip.file('word/document.xml')?.async('string');
      expect(xml).toContain('Accountant');
      if (variant[1] === 'resume-en') expect(xml).not.toContain('<w:bidi/>');
      else expect(xml).toMatch(/<w:bidi(?:\s[^>]*)?\/>/);
      if (variant[1] === 'cover-letter') {
        expect(xml).toContain('متن اول آزمایشی');
        expect(xml).toContain('متن دوم آزمایشی');
      } else {
        expect(xml).toContain('https://example.invalid/portfolio');
        expect(xml).toContain('Excel');
        expect(
          Object.keys(zip.files).some(
            (name) => name.startsWith('word/media/') && name.endsWith('.png'),
          ),
        ).toBe(true);
      }
      await expect
        .poll(() => requests)
        .toEqual([
          { product: 'career' },
          { reservationId: 'synthetic-hold', action: 'confirm' },
          { product: 'career' },
          { reservationId: 'synthetic-hold', action: 'confirm' },
        ]);
    });
  }
  test(`free retains watermarked HTML and blocks clean files (${viewport.width}px)`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const requests = await prepare(page, variants[0], false);
    await expect(page.getByRole('button', { name: 'دانلود PDF' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'دانلود Word' })).toHaveCount(0);
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'دانلود HTML' }).click();
    const download = await event;
    const path = testInfo.outputPath('free.html');
    await download.saveAs(path);
    expect(readFileSync(path, 'utf8')).toContain('class="watermark"');
    expect(requests).toEqual([]);
  });
}

test('font failure cancels the paid reservation without download', async ({ page }) => {
  const requests = await prepare(page, variants[2], true, true);
  const downloads = [] as string[];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole('button', { name: 'دانلود PDF' }).click();
  await expect
    .poll(() => requests)
    .toEqual([{ product: 'career' }, { reservationId: 'synthetic-hold', action: 'cancel' }]);
  expect(downloads).toEqual([]);
  await expect(page.getByRole('button', { name: 'دانلود PDF' })).toBeEnabled();
});

test('denied credit does not download paid output', async ({ page }) => {
  const requests = await prepare(page, variants[0], true, false, true);
  const downloads = [] as string[];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole('button', { name: 'دانلود Word' }).click();
  await expect.poll(() => requests).toEqual([{ product: 'career' }]);
  expect(downloads).toEqual([]);
  await expect(page.getByRole('button', { name: 'دانلود Word' })).toBeEnabled();
});

test('whitespace cover letter cannot proceed to preview or request a paid export', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/export/token') requests.push(request.method());
  });
  await page.goto('/career-tools/resume-builder?type=cover-letter');
  const name = page.locator('#profile-fullName');
  if (!(await name.isVisible())) {
    await page.getByRole('button', { name: 'مرحله بعد' }).click();
  }
  await name.fill('متقاضی نمونه');
  const next = page.getByRole('button', { name: 'مرحله بعد' });
  await next.click();
  const body = page.locator('#cl-body');
  await body.fill('   ');
  await next.click();
  await expect(page.getByText('متن نامه الزامی است').first()).toBeVisible();
  await expect(body).toBeVisible();
  await expect(page.getByRole('button', { name: 'تأیید و دانلود' })).toHaveCount(0);
  expect(requests).toEqual([]);
  await body.fill('بدنه آزمایشی کاورلتر');
  await next.click();
  await expect(body).toHaveCount(0);
});
