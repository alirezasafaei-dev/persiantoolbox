import { expect, test } from '@playwright/test';

for (const javaScriptEnabled of [false, true]) {
  test.describe(`Blog feature with JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled });
    test('keeps the featured title inside its own card', async ({ page, baseURL }) => {
      const origin = new URL('/blog', baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      await page.goto('/blog', { waitUntil: 'domcontentloaded' });
      const label = page.getByRole('heading', { name: 'مقاله ویژه', exact: true });
      const card = label.locator('..').getByRole('link');
      const title = card.getByRole('heading');
      await expect(title).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 390, 412, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const [section, link, text] = await Promise.all([
          label.boundingBox(),
          card.boundingBox(),
          title.boundingBox(),
        ]);
        if (!section || !link || !text) throw new Error('Missing featured article layout');
        expect(text.y).toBeGreaterThanOrEqual(section.y + section.height);
        expect(text.y).toBeGreaterThanOrEqual(link.y);
        expect(text.y + text.height).toBeLessThanOrEqual(link.y + link.height);
        expect(text.width).toBeGreaterThanOrEqual(link.width * 0.7);
        expect(await title.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
      }
    });
  });
}

for (const viewport of [
  { width: 320, height: 844 },
  { width: 360, height: 844 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1440, height: 900 },
]) {
  test(`keeps initial tool-list layout stable and search functional at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // Exercise a cold font arrival deterministically, rather than relying on CI cache timing.
    await page.route('**/*.woff2', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.addInitScript(() => {
      const state = window as Window & { toolsLayoutShift?: number };
      state.toolsLayoutShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (!shift.hadRecentInput)
            state.toolsLayoutShift = (state.toolsLayoutShift ?? 0) + shift.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/tools', { waitUntil: 'networkidle' });
    const search = page.getByLabel('جست‌وجوی ابزار', { exact: true });
    await expect(search).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => document.fonts.ready);
    const cls = await page.evaluate(
      () => (window as Window & { toolsLayoutShift?: number }).toolsLayoutShift,
    );
    console.log(`TOOLS_INITIAL_CLS ${viewport.width} ${cls}`);
    if (cls === undefined) throw new Error('Layout-shift observer did not initialize');
    expect(cls).toBeLessThanOrEqual(0.1);
    await search.fill('JSON');
    await expect(page.locator('main a[href="/tools/json-formatter"]').first()).toBeVisible();
  });
}

for (const path of [
  '/blog',
  '/topics/seo-tools',
  '/developers/api/salary-laws',
  '/contract-tools/rental-lease',
  '/contract-tools/construction-contractor',
]) {
  test(`${path} fits the viewport without horizontal page scrolling`, async ({ page, baseURL }) => {
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 320, 360, 412, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }
  });
}
