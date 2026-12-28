import { readFile } from 'node:fs/promises';
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import jsQR from 'jsqr';
import sharp from 'sharp';

const url = '/validation-tools/image-to-qr';

const generate = (page: Page) => page.getByRole('button', { name: 'تولید QR Code', exact: true });
const download = (page: Page) => page.getByRole('button', { name: 'دانلود QR Code', exact: true });
const payload = (page: Page) => page.getByLabel('متن یا URL', { exact: true });

async function verifyFile(page: Page, info: TestInfo, name: string, expected: string, side = 400) {
  await generate(page).click();
  const [item] = await Promise.all([page.waitForEvent('download'), download(page).click()]);
  expect(await item.failure()).toBeNull();
  expect(item.suggestedFilename()).toMatch(/\.png$/);
  const path = info.outputPath(`${name}.png`);
  await item.saveAs(path);
  const data = await readFile(path);
  const pixels = sharp(data);
  expect(await pixels.metadata()).toMatchObject({ format: 'png', width: side, height: side });
  const buf = await pixels.ensureAlpha().raw().toBuffer();
  const decoded = jsQR(new Uint8ClampedArray(buf), side, side, { inversionAttempts: 'dontInvert' });
  if (!decoded) throw new Error('Downloaded PNG is not a decodable QR code');
  expect(decoded.data).toBe(expected);
  expect(Buffer.from(decoded.binaryData).equals(Buffer.from(expected, 'utf8'))).toBe(true);
  let edge = side,
    blended = 0;
  for (let i = 0; i < buf.length; i += 4) {
    const red = buf[i];
    if (
      (red !== 0 && red !== 255) ||
      red !== buf[i + 1] ||
      red !== buf[i + 2] ||
      buf[i + 3] !== 255
    )
      blended++;
    if (red === 0) {
      const x = (i / 4) % side,
        y = Math.floor(i / (4 * side));
      edge = Math.min(edge, x, y, side - 1 - x, side - 1 - y);
    }
  }
  expect(blended).toBe(0);
  expect(edge).toBeGreaterThanOrEqual(4 * Math.floor(side / (17 + 4 * decoded.version + 8)));
  const actual = await page.getByAltText('QR Code تولید شده', { exact: true }).getAttribute('src');
  expect(actual).toBe(`data:image/png;base64,${data.toString('base64')}`);
}

test.beforeEach(async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await expect(payload(page)).toBeVisible();
});

test('each QR download independently decodes to the current UTF-8 bytes', async ({
  page,
}, info) => {
  const sentinel = 'qa-local-448';
  const sent: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes(sentinel) || req.postData()?.includes(sentinel)) sent.push(req.method());
  });
  for (const [i, value] of [
    'A',
    'B',
    'سلام، ایران ۱۲۳ 🌐',
    'https://example.invalid/qa-local-448?x=3&y=4',
  ].entries()) {
    await payload(page).fill(value);
    await expect(download(page)).toHaveCount(0);
    await verifyFile(page, info, `text-${i}`, value);
  }
  expect(sent).toEqual([]);
});

test('the original audit samples survive reload and edits without sharing a QR', async ({
  page,
}, info) => {
  const samples = [
    'DOT-VERIFY-ONLY-A',
    'DOT-VERIFY-ONLY-B',
    'DOT-QA-20261227-A',
    'DOT-QA-20261227-B',
    'https://example.invalid/qa-27',
  ];
  const outputs = new Set<string>();
  for (const [index, value] of samples.entries()) {
    if (index === 1 || index === 2) {
      await page.reload();
      await expect(payload(page)).toHaveValue('');
    }
    await payload(page).fill(value);
    await expect(download(page)).toHaveCount(0);
    await verifyFile(page, info, `report-${index}`, value);
    outputs.add((await readFile(info.outputPath(`report-${index}.png`))).toString('base64'));
  }
  expect(outputs.size).toBe(samples.length);
});

test('a size edit and a capacity error both revoke the previous QR download', async ({
  page,
}, info) => {
  await payload(page).fill('short');
  await generate(page).click();
  await expect(download(page)).toBeVisible();
  const size = page.getByLabel('اندازه خروجی');
  await size.selectOption('800');
  await expect(download(page)).toHaveCount(0);
  await verifyFile(page, info, 'large', 'short', 800);
  await payload(page).fill('س'.repeat(2500));
  if (await generate(page).isEnabled()) await generate(page).click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: /ظرفیت|بایت|حجم/ })
      .first(),
  ).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await payload(page).fill('نمونه');
  await size.selectOption('1200');
  await verifyFile(page, info, 'recovered', 'نمونه', 1200);
});

test('a small local image round trips, then a damaged replacement clears it', async ({
  page,
}, info) => {
  const upload = page.locator('input[type="file"]');
  const buffer = await sharp({
    create: { width: 4, height: 3, channels: 3, background: { r: 46, g: 110, b: 160 } },
  })
    .png()
    .toBuffer();
  const img = { name: 'sample.png', mimeType: 'image/png', buffer };
  await payload(page).fill('old text');
  await generate(page).click();
  await expect(download(page)).toBeVisible();
  await upload.setInputFiles(img);
  await expect(payload(page)).toHaveValue('');
  await expect(page.getByAltText('تصویر ورودی', { exact: true })).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await verifyFile(page, info, 'local-image', `data:image/png;base64,${buffer.toString('base64')}`);
  for (const invalid of [
    { ...img, buffer: Buffer.from('qa-not-a-png') },
    { ...img, name: 'mismatch.jpg', mimeType: 'image/jpeg' },
    { ...img, buffer: Buffer.alloc(5000, 68) },
  ]) {
    await upload.setInputFiles(invalid);
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(download(page)).toHaveCount(0);
    await expect(generate(page)).toBeDisabled();
    await expect(page.getByAltText('تصویر ورودی', { exact: true })).toHaveCount(0);
  }
  await upload.setInputFiles(img);
  await expect(generate(page)).toBeEnabled();
  await payload(page).fill('new text');
  await expect(page.getByAltText('تصویر ورودی', { exact: true })).toHaveCount(0);
  await verifyFile(page, info, 'recovered-text', 'new text');
});

test('checks UTF-8 bytes at the byte mode limit, including meaningful whitespace', async ({
  page,
}, info) => {
  const atLimit = `${'س'.repeat(1165)}Z`;
  expect(Buffer.byteLength(atLimit)).toBe(2331);
  const input = payload(page);
  await input.fill('    ');
  await expect(generate(page)).toBeDisabled();
  await input.fill('  نمونه  ');
  await verifyFile(page, info, 'spaces', '  نمونه  ');
  await input.fill(atLimit);
  await expect(download(page)).toHaveCount(0);
  await verifyFile(page, info, 'limit', atLimit);
  await input.fill(`${atLimit}Z`);
  if (await generate(page).isEnabled()) await generate(page).click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: /ظرفیت|بایت|حجم/ })
      .first(),
  ).toBeVisible();
  await expect(download(page)).toHaveCount(0);
  await input.fill('A');
  await expect(generate(page)).toBeEnabled();
});

test('round trips the exact bytes for other supported small images and rejects active content', async ({
  page,
}, info) => {
  const input = page.locator('input[type="file"]');
  const picture = sharp({
    create: { width: 10, height: 6, channels: 3, background: { r: 114, g: 79, b: 128 } },
  });
  for (const type of ['jpeg', 'webp'] as const) {
    const buffer = await picture.clone().toFormat(type).toBuffer();
    const mimeType = `image/${type}`;
    await input.setInputFiles({ name: `logo.${type}`, mimeType, buffer });
    await expect(download(page)).toHaveCount(0);
    await expect(generate(page)).toBeEnabled();
    await verifyFile(
      page,
      info,
      `local-${type}`,
      `data:${mimeType};base64,${buffer.toString('base64')}`,
    );
  }
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
  for (const mimeType of ['image/png', 'image/svg+xml']) {
    await input.setInputFiles({ name: 'image.png', mimeType, buffer: svg });
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(download(page)).toHaveCount(0);
    await expect(generate(page)).toBeDisabled();
  }
});

test('the guide describes the manual action and the data URL limitation exactly once', async ({
  page,
}) => {
  const instructions = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) =>
      nodes
        .flatMap((n) => {
          const value = JSON.parse(n.textContent ?? '{}') as Record<string, unknown>;
          return Array.isArray(value['@graph']) ? value['@graph'] : [value];
        })
        .filter((v) => v['@type'] === 'HowTo'),
    );
  expect(instructions).toHaveLength(1);
  const steps = (instructions[0].step as { text: string }[]).map((s) => s.text);
  expect(steps.join(' ')).toContain('تولید QR Code');
  expect(steps.join(' ')).not.toContain('خودکار تولید');
  await expect(page.getByText('بله، QR Code تولید شده با تمام اسکنرها سازگار است.')).toHaveCount(0);
  await expect(page.getByText(/Data URL/i).first()).toBeVisible();
});

test('a late image read cannot replace newer input or revive an old download', async ({
  page,
}, info) => {
  const png = await sharp({
    create: { width: 12, height: 9, channels: 3, background: { r: 88, g: 33, b: 177 } },
  })
    .png()
    .toBuffer();
  const file = page.locator('input[type="file"]');
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function (this: File) {
      if (this.name === 'pending.png') {
        document.documentElement.dataset['read'] = 'waiting';
        await new Promise<void>((resolve) =>
          window.addEventListener('qa-finish', () => resolve(), { once: true }),
        );
        const data = await read.call(this);
        document.documentElement.dataset['read'] = 'returned';
        return data;
      }
      return read.call(this);
    };
  });
  const doc = page.locator('html');
  for (const replace of ['text', 'invalid']) {
    await file.setInputFiles({ name: 'pending.png', mimeType: 'image/png', buffer: png });
    await expect(doc).toHaveAttribute('data-read', 'waiting');
    await expect(download(page)).toHaveCount(0);
    await expect(generate(page)).toBeDisabled();
    if (replace === 'text') {
      await payload(page).fill('جایگزین');
      await verifyFile(page, info, 'fresh', 'جایگزین');
    } else {
      await file.setInputFiles({
        name: 'invalid.png',
        mimeType: 'image/png',
        buffer: Buffer.from('bad'),
      });
      await expect(page.getByRole('alert').first()).toBeVisible();
    }
    await page.evaluate(() => window.dispatchEvent(new Event('qa-finish')));
    await expect(doc).toHaveAttribute('data-read', 'returned');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.getByAltText('تصویر ورودی', { exact: true })).toHaveCount(0);
    if (replace === 'text') {
      await expect(payload(page)).toHaveValue('جایگزین');
      await expect(download(page)).toBeVisible();
    } else {
      await expect(page.getByRole('alert').first()).toBeVisible();
      await expect(download(page)).toHaveCount(0);
      await expect(generate(page)).toBeDisabled();
    }
  }
});
