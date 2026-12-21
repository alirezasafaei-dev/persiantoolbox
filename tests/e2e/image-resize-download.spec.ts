import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const select = async (page: Page, width = 700, height = 150) => {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: '#0a50c8' },
  })
    .png()
    .toBuffer();
  await page.locator('main input[type=file]').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer,
  });
  await expect(page.getByAltText('تصویر اصلی', { exact: true })).toBeVisible();
  await expect(page.getByLabel('عرض تصویر', { exact: true })).toHaveValue(String(width));
};

function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  return {
    width: page.getByLabel('عرض تصویر', { exact: true }),
    height: page.getByLabel('ارتفاع تصویر', { exact: true }),
    quality: page.getByLabel('کیفیت خروجی', { exact: true }),
    png: button('PNG'),
    resize: button('تغییر اندازه'),
    download: button('دانلود تصویر'),
    preview: page.getByAltText('تصویر خروجی', { exact: true }),
  };
}

async function verifyDownload(page: Page, width: number, height: number, format: 'jpeg' | 'png') {
  const { download, preview } = controls(page);
  await expect(preview).toBeVisible();
  await expect(page.getByText(`${width}×${height}`, { exact: true })).toHaveCSS('direction', 'ltr');
  await expect
    .poll(() => preview.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
    .toEqual([width, height]);
  const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
  expect(file.suggestedFilename()).toBe(
    `resized-${width}x${height}.${format === 'jpeg' ? 'jpg' : 'png'}`,
  );
  const bytes = await readFile(await file.path());
  expect(await sharp(bytes).metadata()).toMatchObject({ width, height, format });
  const pixel = await sharp(bytes).removeAlpha().resize(1, 1).raw().toBuffer();
  for (const [index, value] of [10, 80, 200].entries()) {
    expect(Math.abs(pixel.readUInt8(index) - value)).toBeLessThanOrEqual(3);
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'pt-consent',
      JSON.stringify({
        version: 'v2',
        analytics_storage: false,
        ad_storage: false,
        ad_user_data: false,
        ad_personalization: false,
      }),
    );
  });
  await page.goto('/image-tools/resize-image');
  await expect(page.getByRole('button', { name: 'انتخاب تصویر', exact: true })).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`download matches the latest dimensions, format and pixels at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: string[] = [];
    await page.route('**/*', async (route) => {
      const r = route.request();
      if (!['GET', 'HEAD'].includes(r.method())) {
        writes.push(r.method());
        await route.abort();
        return;
      }
      await route.continue();
    });
    await select(page);
    const c = controls(page);
    await c.width.fill('350');
    await expect(c.height).toHaveValue('75');
    await c.resize.click();
    await verifyDownload(page, 350, 75, 'jpeg');
    await c.width.fill('280');
    await expect(c.download).toHaveCount(0);
    await expect(c.preview).toHaveCount(0);
    await c.resize.click();
    await expect(c.download).toBeVisible();
    await c.quality.press('ArrowRight');
    await expect(c.download).toHaveCount(0);
    await c.resize.click();
    await expect(c.download).toBeVisible();
    await c.png.click();
    await expect(c.download).toHaveCount(0);
    await c.resize.click();
    await verifyDownload(page, 280, 60, 'png');
    await c.height.fill('90');
    await expect(c.download).toHaveCount(0);
    await expect(c.preview).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

test('late image encodes cannot replace a newer result or revive a discarded image', async ({
  page,
}) => {
  await select(page);
  const c = controls(page);
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(
        this,
        (blob) => {
          window.addEventListener('finish-first', () => callback(blob), { once: true });
          document.body.dataset['firstReady'] = 'yes';
        },
        type,
        quality,
      );
    };
  });
  await c.resize.click();
  await expect(page.locator('body')).toHaveAttribute('data-first-ready', 'yes');
  await select(page, 120, 80);
  await c.png.click();
  await c.resize.click();
  await expect(c.download).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('finish-first')));
  await verifyDownload(page, 120, 80, 'png');
});

test('a corrupt replacement clears the previous output and allows retry', async ({ page }) => {
  await select(page);
  const c = controls(page);
  await c.resize.click();
  await expect(c.download).toBeVisible();
  await page
    .locator('main input[type=file]')
    .setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await expect(page.locator('main').getByRole('alert')).toBeVisible();
  await expect(c.download).toHaveCount(0);
  await expect(c.resize).toHaveCount(0);
  await select(page, 100, 80);
  await c.resize.click();
  await verifyDownload(page, 100, 80, 'jpeg');
});

test('a browser encoder fallback cannot create a file with the wrong extension', async ({
  page,
}) => {
  await select(page, 72, 16);
  const c = controls(page);
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(this, callback, 'image/png');
    };
  });
  await c.resize.click();
  await expect(page.locator('main').getByRole('alert')).toContainText('فرمت دیگری');
  await expect(c.download).toHaveCount(0);
  await c.png.click();
  await c.resize.click();
  await verifyDownload(page, 72, 16, 'png');
});

test('locked aspect ratio keeps both dimensions within the canvas limits', async ({ page }) => {
  await select(page, 20, 200);
  const c = controls(page);
  await c.width.fill('4096');
  await expect(c.width).toHaveValue('410');
  await expect(c.height).toHaveValue('4096');
  await c.height.fill('1');
  await expect(c.width).toHaveValue('1');
  await expect(c.height).toHaveValue('1');
  await page.getByRole('button', { name: 'حفظ نسبت تصویر' }).click();
  await c.width.fill('22');
  await expect(c.height).toHaveValue('1');
  await c.png.click();
  await c.resize.click();
  await verifyDownload(page, 22, 1, 'png');
});
