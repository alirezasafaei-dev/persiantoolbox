import { expect, test } from '@playwright/test';

const path = '/date-tools/duration-converter';
const canonical = `https://persiantoolbox.ir${path}`;

test.describe('Duration reference without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the category leads to one indexable reference with visible equations and adjacent tasks', async ({
    page,
  }) => {
    await page.goto('/date-tools', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'شروع تبدیل واحد زمان', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator('main h1')).toHaveText('تبدیل واحد زمان');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
    await expect(page.locator('meta[name="robots"]').first()).not.toHaveAttribute(
      'content',
      /noindex/,
    );
    await expect(page.locator('main')).toContainText('۵۲ هفته دقیقاً ۳۶۴ روز است');
    await expect(page.getByText('۲ هفته و ۱ روز', { exact: true })).toBeVisible();
    const notice = page.locator('main noscript');
    await expect(notice).toBeVisible();
    expect(await notice.textContent()).toContain('برای تبدیل مقدار دلخواه جاوااسکریپت');
    await expect(page.getByRole('button', { name: 'تبدیل', exact: true })).not.toBeVisible();
    for (const route of ['date-difference', 'days-until']) {
      await expect(page.locator(`main a[href="/date-tools/${route}"]`).first()).toBeVisible();
    }
    const json = await page.locator('script[type="application/ld+json"]').allTextContents();
    const nodes = json.flatMap((raw) => {
      const item = JSON.parse(raw);
      return item['@graph'] ?? item;
    });
    expect(nodes.filter((node) => node['@type'] === 'BreadcrumbList')).toHaveLength(1);
    expect(
      nodes.some(
        (node) =>
          ['SoftwareApplication', 'WebApplication'].includes(node['@type']) &&
          node.url === canonical,
      ),
    ).toBe(true);
  });
});

test('keeps early input, converts locally, and removes stale results on edit', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(path, baseURL).origin;
  const sent: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  let release = () => {};
  const scripts = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin || request.method() !== 'GET')
      return route.abort();
    if (request.resourceType() === 'script') await scripts;
    return route.continue();
  });
  const input = page.getByLabel('مقدار زمان');
  const convert = page.getByRole('button', { name: 'تبدیل', exact: true });
  try {
    await page.goto(path, { waitUntil: 'commit' });
    await input.fill('۱۵');
    await expect(convert).toBeDisabled();
    release();
    await expect(convert).toBeEnabled();
    await expect(input).toHaveValue('۱۵');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const clipped = await page.locator('main form select').evaluateAll((selects) => {
        const canvas = document.createElement('canvas').getContext('2d');
        if (!canvas) throw new Error('Missing text metrics');
        return selects.flatMap((element) => {
          const select = element as HTMLSelectElement;
          const style = getComputedStyle(select);
          canvas.font = `${style.fontSize} ${style.fontFamily}`;
          const available =
            select.clientWidth -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight) -
            20;
          return Array.from(select.options)
            .filter((option) => canvas.measureText(option.text).width > available)
            .map((option) => option.text);
        });
      });
      expect(clipped, `clipped option at width ${width}`).toEqual([]);
      if (width < 768) {
        await page.setViewportSize({ width, height: 820 });
        const reachable = await convert.evaluate((button) => {
          const box = button.getBoundingClientRect();
          return [box.left + 8, box.right - 8].every((x) => {
            const hit = document.elementFromPoint(x, box.y + box.height / 2);
            return hit !== null && button.contains(hit);
          });
        });
        expect(reachable, `blocked submit at width ${width}`).toBe(true);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel('از واحد').selectOption('day');
    await page.getByLabel('به واحد').selectOption('week');
    await input.press('Enter');
    const status = page.getByRole('status').filter({ hasText: 'معادل است با' });
    await expect(status).toContainText('۲ هفته و ۱ روز');
    await input.fill('۱٬۲');
    await expect(status).toHaveCount(0);
    await convert.click();
    await expect(page.locator('#duration-error')).toBeVisible();
    await expect(input).toBeFocused();
    page.on('request', (request) => {
      const text = request.url() + (request.postData() ?? '');
      if (/79463591|۷۹۴۶۳۵۹۱/.test(text) || text.includes(encodeURIComponent('۷۹۴۶۳۵۹۱')))
        sent.push(request.resourceType());
    });
    await input.fill('۷۹۴۶۳۵۹۱');
    await convert.click();
    await expect(status).toContainText('۷۹٬۴۶۳٬۵۹۱ روز');
    await page.getByRole('button', { name: 'جابه‌جایی واحدها' }).click();
    await expect(status).toContainText('۵۵۶٬۲۴۵٬۱۳۷ روز');
    await page.getByText('معادل در واحدهای دیگر', { exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
    expect(sent).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    release();
  }
});
