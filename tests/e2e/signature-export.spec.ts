import { expect, test } from '@playwright/test';

const route = '/text-tools/signature';
const guide = '/blog/2026-06-12-signature-tool-guide';

test.describe('Signature information in server HTML', () => {
  test.use({ javaScriptEnabled: false });

  test('explains the output and links the tool and Word guide in both directions', async ({
    page,
  }) => {
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('امضای آنلاین');
    await expect(page.locator('main')).toContainText('امضای دیجیتال مبتنی بر گواهی');
    await expect(page.locator('main')).toContainText('پس‌زمینهٔ شفاف');
    await expect(page.locator('main noscript p')).toBeVisible();
    await expect(page.locator('main noscript p')).toContainText('جاوااسکریپت');
    await expect(page.locator('canvas')).toBeHidden();
    const canonical = `https://persiantoolbox.ir${route}`;
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', canonical);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,\s*follow/);
    const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.flatMap((s) => {
        const parsed = JSON.parse(s.textContent ?? '{}');
        return parsed['@graph'] ?? [parsed];
      }),
    );
    const trails = nodes.filter((n) => n['@type'] === 'BreadcrumbList');
    expect(trails).toHaveLength(1);
    expect(trails[0].itemListElement.at(-1)?.item).toBe(canonical);
    expect(nodes.filter((n) => n['@type'] === 'SoftwareApplication')).toMatchObject([
      { url: canonical, isAccessibleForFree: true },
    ]);
    await expect(
      page.getByRole('navigation', { name: 'مسیر ناوبری' }).locator('a[href="/text-tools"]'),
    ).toBeVisible();
    await page.locator(`main a[href="${guide}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${guide}$`));
    await expect(page.locator('h1')).toContainText('Word');
    await expect(page.locator('main')).toContainText('Insert');
    await expect(page.locator('main a[href*="support.microsoft.com"]').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'سؤالات متداول', exact: true })).toHaveCount(1);
    await page.locator(`main a[href$="${route}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${route}$`));
  });
});

test.describe('Signature on a touch screen', () => {
  test.use({
    hasTouch: true,
    viewport: { width: 1080, height: 820 },
  });
  test('a single touch leaves visible ink and clearing after rotation erases every pixel', async ({
    page,
  }) => {
    await page.goto(route, { waitUntil: 'load' });
    await expect(page.getByRole('slider', { name: 'ضخامت قلم' })).toBeEnabled();
    const reject = page.getByRole('button', { name: /^رد همه/ });
    if (await reject.isVisible()) {
      await reject.click();
    }
    const canvas = page.locator('canvas');
    const download = page.getByRole('button', { name: 'دانلود PNG (شفاف)', exact: true });
    const ink = () =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        const ctx = el.getContext('2d');
        if (!ctx) {
          throw new Error('Missing canvas');
        }
        const pixels = ctx.getImageData(0, 0, el.width, el.height).data;
        let total = 0;
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i]) {
            total++;
          }
        }
        return total;
      });
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    if (!box) {
      throw new Error('Missing drawing surface');
    }
    await expect(download).toBeDisabled();
    await canvas.tap({ position: { x: Math.floor(box.width * 0.86), y: 64 } });
    await expect(download).toBeEnabled();
    const previous = await ink();
    expect(previous).toBeGreaterThan(0);
    await page.setViewportSize({ width: 320, height: 780 });
    await expect(canvas).toBeVisible();
    expect(await ink()).toBe(previous);
    const undo = page.getByRole('button', { name: 'برگشت یک حرکت' });
    await canvas.tap({ position: { x: 50, y: 52 } });
    expect(await ink()).toBeGreaterThan(previous);
    await undo.click();
    expect(await ink()).toBe(previous);
    await expect(undo).toBeDisabled();
    await page.getByRole('button', { name: 'پاک کردن', exact: true }).click();
    await expect(download).toBeDisabled();
    expect(await ink()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await canvas.tap({ position: { x: 48, y: 58 } });
    expect(await ink()).toBeGreaterThan(0);
    await undo.click();
    await expect(download).toBeDisabled();
    expect(await ink()).toBe(0);
  });
});

test('signature downloads retain ink and separate transparent and white backgrounds', async ({
  page,
}) => {
  await page.goto(route);
  await expect(page.getByRole('slider', { name: 'ضخامت قلم' })).toBeEnabled();
  const reject = page.getByRole('button', { name: /^رد همه/ });
  if (await reject.isVisible()) {
    await reject.click();
  }
  const canvas = page.locator('canvas');
  await canvas.waitFor();
  const draw = async () => {
    await canvas.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Signature canvas missing');
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + 50, { steps: 15 });
    await page.mouse.up();
  };
  const decode = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeEnabled();
    await button.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe(
      name.includes('شفاف') ? 'signature-transparent.png' : 'signature.png',
    );
    const stream = await download.createReadStream();
    if (!stream) throw new Error('PNG download missing');
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const output = document.createElement('canvas');
      output.width = image.width;
      output.height = image.height;
      const ctx = output.getContext('2d');
      if (!ctx) throw new Error('PNG canvas context unavailable');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, output.width, output.height).data;
      let darkInk = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (
          (pixels[i] ?? 255) < 50 &&
          (pixels[i + 1] ?? 255) < 50 &&
          (pixels[i + 2] ?? 255) < 50 &&
          (pixels[i + 3] ?? 0) > 200
        )
          darkInk++;
      }
      const alpha = pixels[3];
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, output.width, output.height);
      const flattened = ctx.getImageData(0, 0, output.width, output.height).data;
      const whiteBackgroundDigest = Array.from(
        await crypto.subtle.digest('SHA-256', flattened).then((digest) => new Uint8Array(digest)),
      );
      return { alpha, darkInk, width: output.width, height: output.height, whiteBackgroundDigest };
    }, Buffer.concat(chunks).toString('base64'));
  };
  const crop = page.getByRole('checkbox', { name: 'حذف حاشیهٔ خالی' });
  const dimensions = await canvas.evaluate((c: HTMLCanvasElement) => ({
    width: c.width,
    height: c.height,
  }));
  await page.getByRole('checkbox', { name: 'پیش‌نمایش شفافیت' }).check();
  for (let cycle = 0; cycle < 2; cycle++) {
    await draw();
    if (cycle === 1) {
      await crop.check();
    }
    const transparent = await decode('دانلود PNG (شفاف)');
    const white = await decode('دانلود PNG (سفید)');
    expect(transparent.alpha).toBe(0);
    expect(white.alpha).toBe(255);
    expect(transparent.darkInk).toBeGreaterThan(50);
    expect(white.darkInk).toBeGreaterThan(50);
    expect(white.whiteBackgroundDigest).toEqual(transparent.whiteBackgroundDigest);
    expect([white.width, white.height]).toEqual([transparent.width, transparent.height]);
    if (cycle === 0) {
      expect(transparent).toMatchObject(dimensions);
    } else {
      expect(transparent.width).toBeLessThan(dimensions.width);
      expect(transparent.height).toBeLessThan(dimensions.height);
    }
    await page.getByRole('button', { name: 'پاک کردن', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'دانلود PNG (شفاف)', exact: true }),
    ).toBeDisabled();
  }
});
