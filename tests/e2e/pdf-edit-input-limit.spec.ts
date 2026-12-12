import { expect, test } from '@playwright/test';
import { pdfWorkerResult, selectPdfWhenReady } from './helpers/pdf-worker';
import { PDFDocument } from 'pdf-lib';

for (const route of [
  'edit/rotate-pages',
  'edit/delete-pages',
  'extract/extract-pages',
  'watermark/add-watermark',
]) {
  test(`${route} rejects empty and oversized selections and accepts a valid retry`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const size = Object.getOwnPropertyDescriptor(Blob.prototype, 'size');
      const getSize = size?.get;
      if (!getSize) throw new Error('Blob size getter is unavailable');
      Object.defineProperty(Blob.prototype, 'size', {
        ...size,
        get(this: Blob) {
          // Exercise the picker boundary without transferring a 50 MiB fixture.
          if (this instanceof File && this.name === 'over-limit.pdf') return 50 * 1024 * 1024 + 1;
          if (this instanceof File && this.name === 'at-limit.pdf') return 50 * 1024 * 1024;
          return getSize.call(this);
        },
      });
    });
    const source = await PDFDocument.create();
    source.addPage();
    source.addPage();
    const bytes = Buffer.from(await source.save());
    const main = page.getByRole('main');
    const input = main.locator('input[type="file"]');
    const url = `/pdf-tools/${route}`;
    if (route === 'edit/rotate-pages' || route === 'watermark/add-watermark') {
      let releaseScripts: () => void = () => {};
      const scriptsReady = new Promise<void>((resolve) => {
        releaseScripts = resolve;
      });
      await page.route('**/_next/static/chunks/*.js', async (request) => {
        await scriptsReady;
        await request.continue();
      });
      try {
        await page.goto(url, { waitUntil: 'commit' });
        await expect(input).toBeDisabled();
      } finally {
        releaseScripts();
      }
    } else {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
    }
    const alert = main.getByRole('alert').filter({ hasText: /خالی است|۵۰/ });
    const select = (name: string, buffer = bytes) =>
      input.setInputFiles({ name, mimeType: 'application/pdf', buffer });

    await expect(input).toBeEnabled(pdfWorkerResult);
    await select('first.pdf');
    // The filename is committed after the Worker counts the pages.
    await expect(main.getByText('first.pdf', { exact: false })).toBeVisible(pdfWorkerResult);
    await select('empty.pdf', Buffer.alloc(0));
    await expect(alert).toContainText('خالی است');
    await expect(main.getByText('first.pdf', { exact: false })).toHaveCount(0);
    await select('over-limit.pdf');
    await expect(alert).toContainText('۵۰');
    await expect(main.getByText('over-limit.pdf', { exact: false })).toHaveCount(0);
    await select('at-limit.pdf');
    await expect(main.getByText('at-limit.pdf', { exact: false })).toBeVisible(pdfWorkerResult);
    await expect(alert).toHaveCount(0);
  });
}

test('PDF picker becomes usable only after hydration', async ({ page }) => {
  let releaseScripts: () => void = () => {};
  const scriptsReady = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    await scriptsReady;
    await route.continue();
  });
  const input = page.locator('main input[type="file"]');
  try {
    await page.goto('/pdf-tools/edit/delete-pages', { waitUntil: 'commit' });
    await expect(input).toBeDisabled();
  } finally {
    releaseScripts();
  }

  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.addPage();
  const name = 'ready-picker.pdf';
  await selectPdfWhenReady(input, {
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(page.getByText(name, { exact: false })).toBeVisible(pdfWorkerResult);
});
