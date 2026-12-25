import { expect, test } from '@playwright/test';

const tools = [
  ['age-calculator', '#age-year'],
  ['shamsi-gregorian', '#shamsi-year'],
  ['date-difference', '#start-year'],
  ['days-until', '#countdown-target'],
  ['weekday-finder', '#wk-year'],
  ['holiday-checker', '#hc-year'],
  ['persian-calendar', 'main input[inputmode="numeric"]'],
] as const;

for (const [slug, selector] of tools) {
  test(`date tool ${slug} prevents input loss before hydration`, async ({ page, baseURL }) => {
    const origin = new URL('/', baseURL).origin;
    let releaseScripts = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route('**/*', async (route) => {
      const request = route.request();
      if (new URL(request.url()).origin !== origin || request.method() !== 'GET') {
        await route.abort();
        return;
      }
      if (/\/_next\/static\/.*\.js(?:\?.*)?$/.test(request.url())) await gate;
      await route.continue();
    });
    await page.setViewportSize({ width: 320, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-26T12:00:00Z'));
    try {
      await page.goto(`/date-tools/${slug}`, { waitUntil: 'commit' });
      const input = page.locator(selector);
      await expect(input).toBeVisible();
      await expect(input).toBeDisabled({ timeout: 5000 });
      await expect(
        page.locator('main [role="status"]').filter({ hasText: 'در حال آماده‌سازی ابزار' }),
      ).toBeVisible();
      releaseScripts();
      await expect(input).toBeEnabled({ timeout: 20000 });
      if (slug === 'age-calculator') {
        await input.fill('۹۷۸');
        await page.locator('#age-month').fill('۱');
        await page.locator('#age-day').fill('۱');
        await expect(page.getByText('427 سال و 9 ماه و 5 روز', { exact: true })).toBeVisible();
      }
    } finally {
      releaseScripts();
    }
  });
}
