import { readFile } from 'node:fs/promises';
import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import sharp from 'sharp';

const broken = {
  name: 'damaged.png',
  mimeType: 'image/png',
  buffer: Buffer.from('not a PNG file'),
};
const png = async (width = 180, height = 120, background = '#1f6c91') => ({
  name: 'sample-geometry.png',
  mimeType: 'image/png',
  buffer: await sharp({ create: { width, height, channels: 4, background } })
    .png({ palette: true, compressionLevel: 9 })
    .toBuffer(),
});

const at = (page: Page) => {
  const main = page.locator('main').first();
  return {
    main,
    choose: main.locator('input[type=file]').first(),
    field: (name: string) => main.getByLabel(name, { exact: true }).first(),
    button: (name: string) => main.getByRole('button', { name, exact: true }).first(),
    error: main.getByRole('alert').first(),
    original: main.getByAltText('تصویر اصلی', { exact: true }),
  };
};

async function open(page: Page, path: string) {
  const response = await page.goto(`/image-tools${path}`);
  expect(response?.status()).toBe(200);
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await expect(at(page).choose).toBeAttached();
}

async function download(page: Page, info: TestInfo, target: Locator, name: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), target.click()]);
  expect(await file.failure()).toBeNull();
  const suffix = name.slice(name.lastIndexOf('.'));
  expect(file.suggestedFilename().endsWith(suffix)).toBe(true);
  const out = info.outputPath(name);
  await file.saveAs(out);
  const bytes = await readFile(out);
  const im = sharp(bytes);
  const meta = await im.metadata();
  expect(meta.format).toBe(suffix === '.jpg' ? 'jpeg' : 'png');
  const raw = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixel = (x: number, y: number) => {
    const off = (raw.info.width * y + x) * 4;
    return Array.from(raw.data.subarray(off, off + 4));
  };
  return { bytes, meta, pixel, raw };
}

test.beforeEach(async ({ page, baseURL }) => {
  const site = new URL('/image-tools', baseURL).origin;
  await page.route('**/*', (route) => {
    const req = route.request();
    return new URL(req.url()).origin === site && ['GET', 'HEAD'].includes(req.method())
      ? route.continue()
      : route.abort();
  });
  await page.setViewportSize({ width: 360, height: 900 });
});

test('compression keeps width before height visually in RTL', async ({ page }) => {
  await open(page, '');
  const { choose, button, main } = at(page);
  await choose.setInputFiles(await png(112, 74));
  await main.locator('#image-max-dimension').fill('56');
  await button('پردازش همه').click();
  await expect(main.locator('a[download]')).toHaveCount(1);
  const dimensions = await main.evaluate((el) => {
    const rows = [];
    for (const n of el.querySelectorAll('div')) {
      if (
        !n.innerText.includes('ابعاد') ||
        n.querySelector('div') !== null ||
        !n.innerText.includes('×')
      )
        continue;
      const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      const digits = [];
      let node: Node | null;
      while ((node = walker.nextNode())) {
        for (const m of (node.textContent ?? '').matchAll(/[۰-۹0-9]+|×/g)) {
          const range = new Range();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const rect = range.getBoundingClientRect();
          digits.push({ text: m[0], x: rect.left, y: rect.top });
        }
      }
      const i = digits.findIndex((c) => c.text === '×'),
        w = digits[i - 1],
        sign = digits[i],
        h = digits[i + 1];
      if (w && sign && h)
        rows.push({
          width: w.text,
          height: h.text,
          ordered: w.x < sign.x && sign.x < h.x && w.y === h.y,
        });
    }
    return rows;
  });
  expect(dimensions).toEqual([
    { width: '۱۱۲', height: '۷۴', ordered: true },
    { width: '۵۶', height: '۳۷', ordered: true },
  ]);
});

test('a fresh compression page never restores the old file chooser without the queue', async ({
  page,
}) => {
  await open(page, '');
  const { choose, button, main } = at(page);
  await choose.setInputFiles(await png(132, 82));
  await button('پردازش همه').click();
  await expect(main.locator('a[download]')).toHaveCount(1);
  await choose.setInputFiles(broken);
  await expect(main.getByRole('heading', { name: broken.name, exact: true })).toBeVisible();
  await page.reload();
  await expect(choose).toBeEnabled();
  await expect(button('پردازش همه')).toHaveCount(0);
  await expect(main.locator('a[download]')).toHaveCount(0);
  await expect(choose).toHaveValue('');
  expect(await choose.evaluate((el) => (el as HTMLInputElement).files?.length)).toBe(0);
});

for (const rotate of [true, false]) {
  test(`theme changes keep ${rotate ? 'rotation' : 'caption'} input readable on each frame`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await open(page, rotate ? '/rotate-image' : '/text-on-image');
    const { choose, field } = at(page);
    await choose.setInputFiles(await png(480, 320));
    const input = field(rotate ? 'زاویه چرخش' : 'متن روی تصویر');
    await input.fill(rotate ? '90' : 'تصویر من');
    for (const label of ['حالت تاریک', 'حالت روشن']) {
      const toggle = page.getByRole('button', { name: label, exact: true }).first();
      await expect(toggle).toBeVisible();
      const contrast = await input.evaluate(async (el, name) => {
        const luminance = (color: string) => {
          const rgb = color
            .match(/\d+(?:\.\d+)?/g)
            ?.slice(0, 3)
            .map(Number);
          if (!rgb || rgb.length !== 3) throw new Error('Expected computed RGB');
          return rgb.reduce((sum, value, i) => {
            const channel = value / 255;
            const linear =
              channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            return sum + linear * ([0.2126, 0.7152, 0.0722][i] ?? 0);
          }, 0);
        };
        const target = Array.from(document.querySelectorAll('button')).find(
          (b) => b.getAttribute('aria-label') === name && b.getClientRects().length,
        );
        if (!target) throw new Error('Theme switch is missing');
        target.click();
        const started = performance.now();
        let ratio = Infinity;
        do {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const style = getComputedStyle(el);
          const fg = luminance(style.color),
            bg = luminance(style.backgroundColor);
          ratio = Math.min(ratio, (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05));
        } while (performance.now() - started < 350);
        return ratio;
      }, label);
      await expect(page.locator('html')).toHaveClass(
        label === 'حالت تاریک' ? /\bdark\b/ : /\blight\b/,
      );
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('image generation consent target stays usable on mobile when admission is closed', async ({
  page,
}) => {
  await page.route('**/api/image-generation', async (route) => {
    expect(route.request().method()).toBe('GET');
    await route.fulfill({ status: 503, json: { code: 'unavailable' } });
  });
  await page.goto('/image-tools/ai-image-generator');
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  const main = page.locator('main').first();
  if (process.env['IMAGE_GENERATION_ENABLED'] !== 'true') {
    await expect(main.getByText('تصویرساز در حال آماده‌سازی است.')).toBeVisible();
    await expect(main.getByRole('textbox', { name: 'توضیح تصویر' })).toHaveCount(0);
    await expect(main.getByRole('button', { name: 'ساخت تصویر' })).toHaveCount(0);
    return;
  }
  const consent = main.locator('form').first().getByRole('checkbox');
  await expect(main.getByText(/در دسترس نیست/)).toBeVisible();
  await expect(consent).toBeDisabled();
  await expect(consent).toHaveAccessibleName(/ارسال توضیح/);
  const box = await consent.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(24);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(24);
});

test('the external trust badge waits for the footer and keeps a working link on failure', async ({
  page,
}) => {
  const attempts: Array<{ image: boolean; readOnly: boolean; privateReferrer: boolean }> = [];
  await page.route('https://trustseal.enamad.ir/**', (route) => {
    const req = route.request();
    const referrer = req.headers()['referer'];
    attempts.push({
      image: req.resourceType() === 'image',
      readOnly: req.method() === 'GET' && !req.postData(),
      privateReferrer: !referrer || referrer === `${new URL(page.url()).origin}/`,
    });
    return route.abort();
  });
  const result = await page.goto('/image-tools/ai-image-generator');
  expect(result?.ok()).toBe(true);
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  const badge = page.getByRole('link', { name: 'مشاهده نماد اعتماد الکترونیکی جعبه ابزار فارسی' });
  await expect(badge).toHaveCount(1);
  const target = await badge.getAttribute('href');
  expect(Boolean(target && new URL(target).origin === 'https://trustseal.enamad.ir')).toBe(true);
  await expect(badge).not.toBeInViewport();
  await expect(badge.locator('img[src]')).toHaveCount(0);
  expect(attempts).toEqual([]);
  await badge.scrollIntoViewIfNeeded();
  await expect(badge).toBeInViewport();
  await expect.poll(() => attempts.length).toBe(1);
  await expect(badge).toHaveText('نماد اعتماد الکترونیکی');
  await expect(badge).toHaveAttribute('rel', /noreferrer/);
  expect((await badge.getAttribute('href')) === target).toBe(true);
  expect(attempts).toEqual([{ image: true, readOnly: true, privateReferrer: true }]);
});

test('removing a file clears the native selection for a same-file retry', async ({ page }) => {
  await open(page, '');
  const { choose, button, main } = at(page);
  const image = await png();
  for (const label of ['حذف', 'پاک کردن همه']) {
    await choose.setInputFiles(image);
    await expect(main.getByRole('heading', { name: image.name, exact: true })).toBeVisible();
    expect(await choose.evaluate((el) => (el as HTMLInputElement).files?.length)).toBe(1);
    await button(label).click();
    await expect(main.getByRole('heading', { name: image.name, exact: true })).toHaveCount(0);
    expect(await choose.evaluate((el) => (el as HTMLInputElement).files?.length)).toBe(0);
  }
});

test('resize explains and renders the white JPEG background while preserving PNG alpha', async ({
  page,
}, info) => {
  await open(page, '/resize-image');
  const { main, button, choose } = at(page);
  await choose.setInputFiles(await png(120, 80, '#00000000'));
  const resize = button('تغییر اندازه');
  await expect(resize).toBeEnabled();
  await expect(main.getByText(/در JPG.*شفاف.*سفید/)).toBeVisible();
  await resize.click();
  const link = button('دانلود تصویر');
  const jpg = await download(page, info, link, 'flattened.jpg');
  expect(jpg.pixel(59, 39)).toEqual([255, 255, 255, 255]);
  await button('PNG').click();
  await expect(link).toHaveCount(0);
  await resize.click();
  const transparent = await download(page, info, link, 'transparent.png');
  expect(transparent.pixel(59, 39)[3]).toBe(0);
});

test('changing format, dimension, quality or background revokes the last file', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url) => {
      document.documentElement.dataset['revoked'] = url;
      revoke(url);
    };
  });
  await open(page, '#compress');
  const { main, choose, button, field } = at(page);
  const type = main.locator('#image-output-format');
  const run = button('پردازش همه');
  const size = main.locator('#image-max-dimension');
  const save = main.locator('a[download]');
  const source = await png();
  await choose.setInputFiles(source);
  await run.click();
  const url = await save.getAttribute('href');
  expect(url).toMatch(/^blob:/);
  const initial = await download(page, info, save, 'auto.png');
  await type.selectOption('image/jpeg');
  await expect(save).toHaveCount(0);
  if (!url) throw new Error('Missing local URL');
  await expect(page.locator('html')).toHaveAttribute('data-revoked', url);
  expect(initial.bytes.equals(source.buffer)).toBe(true);
  await size.fill('90');
  await run.click();
  const scaled = await download(page, info, save, 'scaled.jpg');
  expect(scaled.meta).toMatchObject({ width: 90, height: 60 });
  await main.locator('#image-quality').press('ArrowLeft');
  await expect(save).toHaveCount(0);
  await run.click();
  await expect(save).toHaveCount(1);
  await field('مقدار رنگ پس‌زمینه JPG').fill('#ff7610');
  await expect(save).toHaveCount(0);
  await run.click();
  await expect(save).toHaveCount(1);
  await size.fill('-2');
  await expect(save).toHaveCount(0);
  await expect(run).toBeDisabled();
  await expect(size).toHaveAttribute('aria-invalid', 'true');
  await size.fill('۸۰');
  await expect(run).toBeEnabled();
  await run.click();
  const recovered = await download(page, info, save, 'changed.jpg');
  expect(recovered.meta).toMatchObject({ width: 80, height: 53 });
});

for (const rotate of [true, false]) {
  test(`${rotate ? 'rotate' : 'text'} replaces the input transactionally and rejects damaged files`, async ({
    page,
  }, info) => {
    await open(page, rotate ? '/rotate-image' : '/text-on-image');
    const { choose, button, field, error, original } = at(page);
    await choose.setInputFiles(await png(320, 240));
    const setting = field(rotate ? 'زاویه چرخش' : 'متن روی تصویر');
    const run = button(rotate ? 'چرخش' : 'افزودن متن'),
      save = button('دانلود');
    await expect(original).toBeVisible();
    await setting.fill(rotate ? '90' : 'نوشته آزمایشی');
    await run.click();
    const result = await download(page, info, save, 'first.png');
    expect(result.meta).toMatchObject(
      rotate ? { width: 240, height: 320 } : { width: 320, height: 240 },
    );
    await setting.fill(rotate ? '45' : '');
    await expect(save).toHaveCount(0);
    await choose.setInputFiles(broken);
    await expect(error).toBeVisible();
    await expect(original).toHaveCount(0);
    await expect(save).toHaveCount(0);
    expect((await run.count()) === 0 || (await run.isDisabled())).toBe(true);
    await choose.setInputFiles(await png(300, 220, '#ab4321'));
    await expect(original).toBeVisible();
    await setting.fill(rotate ? '90' : 'دوباره');
    await run.click();
    const next = await download(page, info, save, 'second.png');
    expect(next.meta).toMatchObject(
      rotate ? { width: 220, height: 300 } : { width: 300, height: 220 },
    );
    expect(next.pixel(8, 8)).toEqual([171, 67, 33, 255]);
  });
}

test('a late decode never revives a prior source after a damaged replacement', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const real = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await real.call(this);
      if (this.naturalWidth === 81) {
        document.documentElement.dataset['pendingDecode'] = '1';
        await new Promise<void>((resolve) =>
          window.addEventListener('qa-finish-decode', () => resolve(), { once: true }),
        );
        document.documentElement.dataset['finishedDecode'] = '1';
      }
    };
  });
  await open(page, '/rotate-image');
  const { choose, button, original, error } = at(page);
  await choose.setInputFiles(await png());
  await expect(original).toBeVisible();
  await choose.setInputFiles(await png(81, 57, '#fed210'));
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-pending-decode', '1');
  await expect(original).toHaveCount(0);
  await choose.setInputFiles(broken);
  await expect(error).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('qa-finish-decode')));
  await expect(root).toHaveAttribute('data-finished-decode', '1');
  await expect(error).toBeVisible();
  await expect(original).toHaveCount(0);
  await expect(button('دانلود')).toHaveCount(0);
  await choose.setInputFiles(await png(100, 63));
  await button('چرخش').click();
  const after = await download(page, info, button('دانلود'), 'replacement.png');
  expect(after.meta).toMatchObject({ width: 63, height: 100 });
});

for (const batch of [false, true]) {
  test(`late encoder in ${batch ? 'the compression queue' : 'the editor'} cannot publish stale pixels`, async ({
    page,
  }, info) => {
    await page.addInitScript((fallback) => {
      if (fallback)
        Object.defineProperty(window, 'OffscreenCanvas', { value: undefined, configurable: true });
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb, format, quality) {
        if (
          (this.width !== 180 && this.width !== 120) ||
          document.documentElement.dataset['pendingBlob']
        )
          return encode.call(this, cb, format, quality);
        encode.call(
          this,
          (blob) => {
            window.addEventListener(
              'qa-finish-blob',
              () => {
                cb(blob);
                document.documentElement.dataset['finishedBlob'] = '1';
              },
              { once: true },
            );
            document.documentElement.dataset['pendingBlob'] = '1';
          },
          format,
          quality,
        );
      };
    }, batch);
    await open(page, batch ? '#compress' : '/rotate-image');
    const { main, choose, button, field } = at(page);
    const root = page.locator('html'),
      action = button(batch ? 'پردازش همه' : 'چرخش');
    const save = batch ? main.locator('a[download]') : button('دانلود');
    await choose.setInputFiles(await png());
    await action.click();
    await expect(root).toHaveAttribute('data-pending-blob', '1');
    if (batch) await main.locator('#image-output-format').selectOption('image/jpeg');
    else await field('زاویه چرخش').fill('180');
    await page.evaluate(() => window.dispatchEvent(new Event('qa-finish-blob')));
    await expect(root).toHaveAttribute('data-finished-blob', '1');
    await expect(action).toBeEnabled();
    await expect(save).toHaveCount(0);
    await action.click();
    const result = await download(page, info, save, batch ? 'latest.jpg' : 'latest.png');
    expect(result.meta).toMatchObject({ width: 180, height: 120 });
  });
}

test('conversion detects damaged input, reports static output and keeps real alpha', async ({
  page,
}, info) => {
  await open(page, '/image-format-converter');
  const { main, choose, error, button } = at(page);
  await choose.setInputFiles(broken);
  await expect(error).toBeVisible();
  await expect(button('تبدیل فرمت')).toBeDisabled();
  await expect(main).toContainText(/متحرک/);
  await expect(main).toContainText(/فراداده|EXIF/);
  await choose.setInputFiles(await png(100, 80, '#8a592040'));
  await button('PNG').click();
  await button('تبدیل فرمت').click();
  const save = button('دانلود تصویر تبدیل شده');
  const image = await download(page, info, save, 'converted.png');
  expect(image.pixel(12, 40)[3]).toBe(64);
  await button('JPG').click();
  await expect(save).toHaveCount(0);
});

test('multiline Persian and English text stays inside the image or shows a fit error', async ({
  page,
}, info) => {
  await open(page, '/text-on-image');
  const { field, button, choose, error } = at(page);
  await choose.setInputFiles(await png(800, 600, '#112233'));
  const text = field('متن روی تصویر'),
    save = button('دانلود');
  await text.fill('نمونه فارسی با چند کلمه و عبارت طولانی در این بخش\nQA example 2026\nسطر آخر');
  await field('اندازه فونت').fill('64');
  await button('وسط').click();
  await button('افزودن متن').click();
  const { raw } = await download(page, info, save, 'wrapped.png');
  const rows = new Set<number>();
  let left = 800,
    right = 0;
  for (let i = 0; i < raw.data.length; i += 4) {
    if ((raw.data[i] ?? 0) < 115) continue;
    const x = (i / 4) % 800;
    left = Math.min(left, x);
    right = Math.max(right, x);
    rows.add(Math.floor(i / 3200));
  }
  expect(left).toBeGreaterThan(0);
  expect(right).toBeLessThan(799);
  expect([...rows].filter((y) => !rows.has(y - 1)).length).toBeGreaterThanOrEqual(3);
  await text.fill('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(85));
  await button('افزودن متن').click();
  await expect(error).toBeVisible();
  await expect(save).toHaveCount(0);
});

function unexpectedRemovalRequest(value: string, site: string) {
  const url = new URL(value);
  if (url.origin !== site) return true;
  const asset = /(?:\.(?:wasm|onnx)(?:\.(?:gz|br))?|(?:^|\/)resources\.json)(?:[?#]|$)/i;
  return asset.test(url.pathname) || [...url.searchParams.values()].some((v) => asset.test(v));
}

test('removal traffic checks the whole origin and model assets separately', () => {
  const site = 'http://localhost:3100';
  for (const url of [
    'https://models.invalid/weights',
    'http://localhost:3201/file',
    `${site}/binary.wasm?v=2`,
    `${site}/assets/weights.ONNX.gz`,
    `${site}/model/resources.json`,
    `${site}/download?file=weights.onnx`,
  ]) {
    expect(unexpectedRemovalRequest(url, site)).toBe(true);
  }
  expect(unexpectedRemovalRequest(`blob:${site}/file`, site)).toBe(false);
  expect(unexpectedRemovalRequest(`${site}/search?q=staticimgly.com`, site)).toBe(false);
});

test('plain removal keeps enclosed colors, supports retry and loads no remote model', async ({
  page,
  baseURL,
}, info) => {
  const site = new URL('/image-tools', baseURL).origin;
  const external: string[] = [];
  page.on('request', (req) => {
    if (unexpectedRemovalRequest(req.url(), site)) external.push(req.resourceType());
  });
  await open(page, '/image-background-remover');
  const { main, button, choose, error } = at(page);
  await expect(main).toContainText(/یک[‌ ]?دست|تک[‌ ]?رنگ/);
  await choose.setInputFiles(await png(100, 72));
  await button('حذف پس‌زمینه').click();
  await expect(error).toBeVisible();
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="72"><rect width="100" height="72" fill="white"/><rect x="12" y="12" width="76" height="48" fill="#184578"/><rect x="43" y="30" width="14" height="12" fill="white"/></svg>';
  await choose.setInputFiles({
    name: 'enclosed.png',
    mimeType: 'image/png',
    buffer: await sharp(Buffer.from(svg)).png().toBuffer(),
  });
  await button('حذف پس‌زمینه').click();
  const image = await download(page, info, button('دانلود بدون پس‌زمینه'), 'cutout.png');
  expect(image.pixel(4, 4)).toEqual([0, 0, 0, 0]);
  expect(image.pixel(50, 36)).toEqual([255, 255, 255, 255]);
  expect(image.pixel(15, 15)).toEqual([24, 69, 120, 255]);
  await choose.setInputFiles(broken);
  await expect(error).toBeVisible();
  await expect(button('دانلود بدون پس‌زمینه')).toHaveCount(0);
  expect(external).toEqual([]);
});

test('discarding an active batch cancels waiting files and releases all source URLs', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'OffscreenCanvas', { value: undefined, configurable: true });
    const encode = HTMLCanvasElement.prototype.toBlob;
    const revoke = URL.revokeObjectURL.bind(URL);
    const released = new Set<string>();
    URL.revokeObjectURL = (url) => {
      released.add(url);
      document.documentElement.dataset['released'] = JSON.stringify([...released]);
      revoke(url);
    };
    let pending = 0,
      finished = 0;
    HTMLCanvasElement.prototype.toBlob = function (cb, format, quality) {
      if (this.width !== 180) return encode.call(this, cb, format, quality);
      encode.call(
        this,
        (blob) => {
          window.addEventListener(
            'qa-release',
            () => {
              cb(blob);
              document.documentElement.dataset['settled'] = String(++finished);
            },
            { once: true },
          );
          document.documentElement.dataset['encoding'] = String(++pending);
        },
        format,
        quality,
      );
    };
  });
  await open(page, '#compress');
  const { main, choose, button } = at(page);
  const input = await png();
  await choose.setInputFiles(
    Array.from({ length: 5 }, (_, idx) => ({ ...input, name: `qa-${idx}.png` })),
  );
  const images = main.locator('img[src^="blob:"]');
  await expect(images).toHaveCount(5);
  const sources = await images.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('src')),
  );
  await button('پردازش همه').click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-encoding', '3');
  await expect(button('پاک کردن همه')).toBeEnabled();
  await button('پاک کردن همه').click();
  await expect(images).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('qa-release')));
  await expect(root).toHaveAttribute('data-settled', '3');
  await expect(main.locator('a[download]')).toHaveCount(0);
  const released = await root.getAttribute('data-released');
  expect(JSON.parse(released ?? '[]')).toEqual(expect.arrayContaining(sources));
  await choose.setInputFiles(await png(114, 78));
  await button('پردازش همه').click();
  await expect(main.locator('a[download]')).toHaveCount(1);
  await expect(root).toHaveAttribute('data-encoding', '3');
});

test('a silent PNG encoder fallback cannot be downloaded as a JPEG', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'OffscreenCanvas', { value: undefined, configurable: true });
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb, format, quality) {
      if (format === 'image/jpeg') {
        return encode.call(
          this,
          (blob) => cb(blob ? new Blob([blob], { type: 'image/jpeg' }) : null),
          'image/png',
        );
      }
      return encode.call(this, cb, format, quality);
    };
  });
  await open(page, '#compress');
  const { main, choose, error, button } = at(page);
  await choose.setInputFiles(await png());
  await main.locator('#image-output-format').selectOption('image/jpeg');
  await button('پردازش همه').click();
  await expect(error).toBeVisible();
  await expect(main.locator('a[download]')).toHaveCount(0);
  await main.locator('#image-output-format').selectOption('image/png');
  await button('پردازش همه').click();
  await expect(main.locator('a[download]')).toHaveCount(1);
  await expect(main.locator('#image-quality')).toBeDisabled();
});

test('invalid edges and ratio clamping receive explicit feedback and clear on correction', async ({
  page,
}) => {
  await open(page, '/resize-image');
  const { choose, error, main } = at(page);
  await choose.setInputFiles(await png(120, 240));
  const width = main.getByLabel(/عرض/).first();
  for (const entry of ['0', '-9', '999999', '4096']) {
    await width.fill(entry);
    await width.blur();
    await expect(error).toBeVisible();
    await expect(error).toContainText(/۱|۴۰۹۶|۴٬۰۹۶/);
    await width.fill('200');
    await expect(error).toHaveCount(0);
  }
});

test('an extreme aspect ratio cannot round a compressed edge down to zero', async ({
  page,
}, info) => {
  await open(page, '#compress');
  const { main, choose, button } = at(page);
  await choose.setInputFiles(await png(1, 3700));
  await main.locator('#image-max-dimension').fill('20');
  await main.locator('#image-output-format').selectOption('image/png');
  await button('پردازش همه').click();
  const actual = await download(page, info, main.locator('a[download]'), 'narrow.png');
  expect(actual.meta).toMatchObject({ width: 1, height: 20 });
  expect(actual.pixel(0, 8)).toEqual([31, 108, 145, 255]);
});

test('one corrupt member cannot turn a PNG increase into an apparent saving', async ({
  page,
}, info) => {
  await open(page, '#compress');
  const { main, choose, button, error } = at(page);
  const a = await png(600, 320),
    b = await png(110, 90, '#0e5f8340');
  await choose.setInputFiles([
    a,
    { ...broken, buffer: Buffer.alloc(50000, 77) },
    { ...b, name: 'alpha.png' },
  ]);
  await main.locator('#image-output-format').selectOption('image/png');
  await button('پردازش همه').click();
  const links = main.locator('a[download]');
  await expect(links).toHaveCount(2);
  await expect(error).toBeVisible();
  await expect(error).toContainText(/[آ-ی]/);
  await expect(error).not.toContainText(/decode|invalid|bitmap|error|data is broken/i);
  const f = await download(page, info, links.nth(0), 'one.png');
  const g = await download(page, info, links.nth(1), 'two.png');
  expect(g.pixel(20, 20)[3]).toBe(64);
  const bytes = a.buffer.length + b.buffer.length;
  const delta = ((f.bytes.length + g.bytes.length - bytes) * 100) / bytes;
  expect(delta).toBeGreaterThan(0);
  const summary = main.getByText('خلاصه پردازش', { exact: true }).locator('../../..');
  await expect(summary).toContainText('افزایش');
  const value = (await summary.innerText())
    .replace(/[۰-۹٠-٩]/gu, (d) => String(d.charCodeAt(0) % 16))
    .replaceAll('٫', '.')
    .replaceAll('٬', '')
    .replace(/[\u061c\u200e\u200f\u2066-\u2069]/g, '');
  const percent = Number(/\+(\d+(?:\.\d+)?)\s*[%٪]/.exec(value)?.[1]);
  expect(Math.abs(delta - percent)).toBeLessThan(0.051);
  await main.locator('#image-output-format').selectOption('auto');
  await expect(links).toHaveCount(0);
  await button('پردازش همه').click();
  await expect(links).toHaveCount(2);
  await expect(main).toContainText(/فراداده|EXIF/);
  const original = await download(page, info, links.first(), 'kept.png');
  expect(original.bytes.equals(a.buffer)).toBe(true);
});

for (const resize of [true, false]) {
  test(`rejects mislabeled bytes in ${
    resize ? 'resize' : 'conversion'
  } and recovers with a new format`, async ({ page }, info) => {
    await open(page, resize ? '/resize-image' : '/image-format-converter');
    const { choose, button, error } = at(page);
    await choose.setInputFiles(await png(94, 57));
    const run = button(resize ? 'تغییر اندازه' : 'تبدیل فرمت'),
      save = button(resize ? 'دانلود تصویر' : 'دانلود تصویر تبدیل شده');
    await expect(run).toBeEnabled();
    await page.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb, format, quality) {
        if (format === 'image/jpeg') {
          return encode.call(
            this,
            (blob) => cb(blob ? new Blob([blob], { type: 'image/jpeg' }) : null),
            'image/png',
          );
        }
        return encode.call(this, cb, format, quality);
      };
    });
    await run.click();
    await expect(error).toContainText(/فرمت|تصویر/);
    await expect(save).toHaveCount(0);
    await button('PNG').click();
    await run.click();
    const actual = await download(page, info, save, 'fixed.png');
    expect(actual.meta).toMatchObject({ width: 94, height: 57 });
  });
}
