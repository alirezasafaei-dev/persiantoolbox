import { expect, test, type Download, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';

async function input(page: Page, path: string) {
  const pdf = await PDFDocument.create();
  for (const width of [171, 181, 191]) pdf.addPage([width, 200]);
  await page.goto(`/pdf-tools/${path}`);
  const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await consent.isVisible()) await consent.click();
  const picker = page.getByLabel('انتخاب فایل PDF', { exact: true });
  await expect(picker).toBeEnabled();
  if (path === 'edit/delete-pages') {
    await expect(page.locator('#delete-pages-input')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#delete-pages-validation')).toHaveCount(0);
  }
  await picker.setInputFiles({
    name: 'pages.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
}

test('delete and reorder only run with valid page input and produce the requested order', async ({
  page,
}, info) => {
  test.setTimeout(75000);
  for (const [route, id, button, invalid, valid, widths] of [
    ['delete-pages', 'delete-pages-input', 'حذف صفحات', '۱-۳', '۲', [171, 191]],
    ['reorder-pages', 'reorder-pages-input', 'جابجایی صفحات', '۱,۱,۳', '۳,۱,۲', [191, 171, 181]],
  ] as const) {
    await input(page, `edit/${route}`);
    const field = page.locator(`#${id}`);
    const action = page.getByRole('button', { name: button, exact: true });
    await field.fill(invalid);
    await expect(action).toBeDisabled();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await field.fill('۹۹');
    await expect(action).toBeDisabled();
    await field.fill(valid);
    await expect(action).toBeEnabled();
    await action.click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'دانلود فایل', exact: true }).click(),
    ]);
    const path = info.outputPath(`${route}.pdf`);
    await download.saveAs(path);
    expect(
      (await PDFDocument.load(readFileSync(path))).getPages().map((p) => p.getWidth()),
    ).toEqual(widths);
  }
});

test('rotation keeps the selected angle and affects only the selected page', async ({
  page,
}, info) => {
  await input(page, 'edit/rotate-pages');
  const angle = page
    .getByRole('button', { name: '۱۸۰°' })
    .or(page.getByRole('button', { name: '180°' }));
  await angle.click();
  await page.locator('#rotate-pages-input').fill('۲');
  await expect(angle).toHaveAttribute('aria-pressed', 'true');
  const rotate = page.getByRole('button', { name: 'چرخش صفحات', exact: true });
  await expect(rotate).toBeEnabled();
  await rotate.click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'دانلود فایل', exact: true }).click(),
  ]);
  const path = info.outputPath('rotated.pdf');
  await download.saveAs(path);
  const pages = (await PDFDocument.load(readFileSync(path))).getPages();
  expect(pages.map((p) => p.getRotation().angle)).toEqual([0, 180, 0]);
  await expect(angle).toHaveAttribute('aria-pressed', 'true');
});

test('PDF to image downloads a real ZIP with one PNG per page', async ({ page }, info) => {
  test.setTimeout(75000);
  const convert = page.getByRole('button', { name: 'تبدیل به تصویر', exact: true });
  let release = () => {};
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/pdf.worker.min.mjs', async (route) => {
    await hold;
    await route.continue();
  });
  try {
    await input(page, 'convert/pdf-to-image');
    await expect(page.getByText('در حال بررسی فایل PDF…', { exact: true })).toBeVisible();
    await expect(convert).toBeDisabled();
  } finally {
    release();
  }
  await expect(convert).toBeEnabled();
  await convert.click();
  const archiveLink = page.getByRole('link', { name: 'دانلود فایل ZIP', exact: true });
  await expect(archiveLink).toHaveCount(0);
  const preparedDownloads: string[] = [];
  const countPreparation = (item: Download) => preparedDownloads.push(item.suggestedFilename());
  page.on('download', countPreparation);
  const prepare = page.getByRole('button', { name: 'آماده‌سازی ZIP', exact: true });
  await expect(prepare).toBeEnabled();
  // Hold just the first real PNG read so cancellation is deterministic.
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsArrayBuffer;
    FileReader.prototype.readAsArrayBuffer = function (blob) {
      if (blob.type !== 'image/png') return read.call(this, blob);
      FileReader.prototype.readAsArrayBuffer = read;
      document.documentElement.dataset['archiveRead'] = 'pending';
      window.addEventListener(
        'qa-release-image',
        () => {
          this.addEventListener(
            'loadend',
            () => {
              document.documentElement.dataset['archiveRead'] = 'finished';
            },
            { once: true },
          );
          read.call(this, blob);
        },
        { once: true },
      );
    };
  });
  await prepare.press('Enter');
  const root = page.locator('html');
  try {
    await expect(root).toHaveAttribute('data-archive-read', 'pending');
    await expect(page.locator('#pdf-to-image-pages')).toBeDisabled();
    await page.getByRole('button', { name: 'لغو آماده‌سازی ZIP', exact: true }).press('Enter');
    await expect(prepare).toBeFocused();
    await expect(page.locator('a[download$=".png"]')).toHaveCount(3);
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('qa-release-image')));
  }
  await expect(root).toHaveAttribute('data-archive-read', 'finished');
  await expect(archiveLink).toHaveCount(0);
  await prepare.click();
  await expect(archiveLink).toBeVisible();
  page.off('download', countPreparation);
  expect(preparedDownloads).toEqual([]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'دانلود فایل ZIP', exact: true }).click(),
  ]);
  const path = info.outputPath('images.zip');
  await download.saveAs(path);
  const zip = await JSZip.loadAsync(readFileSync(path), { checkCRC32: true });
  const images = Object.values(zip.files).filter((file) => !file.dir && file.name.endsWith('.png'));
  expect(images).toHaveLength(3);
  for (const [index, file] of images.entries()) {
    const data = await file.async('nodebuffer');
    expect(data.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(Math.abs(data.readUInt32BE(16) - (171 + 10 * index) * 1.5)).toBeLessThan(2);
    expect(data.readUInt32BE(20)).toBe(300);
  }
  await page.locator('#pdf-to-image-pages').fill('۱');
  await expect(archiveLink).toHaveCount(0);
  await expect(page.locator('a[download$=".png"]')).toHaveCount(0);
});
