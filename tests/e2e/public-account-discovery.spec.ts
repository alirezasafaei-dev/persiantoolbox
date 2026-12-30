import { expect, test, type Page, type Request } from '@playwright/test';
import { getCategories, getCategoryDisplayEntries } from '@/lib/tools-registry';

const localOnly = async (page: Page, baseURL: string | undefined) => {
  const local = new URL(baseURL ?? '');
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== local.origin || !['HEAD', 'GET'].includes(route.request().method()))
      return route.abort();
    return route.continue();
  });
};
const banner = (page: Page) => page.getByRole('dialog', { name: 'cookie consent' });
const rejectFirst = async (page: Page) => {
  await banner(page).getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
  await expect(banner(page)).toHaveCount(0);
};
const consent = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pt-consent') ?? 'null') as unknown);

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });
test.beforeEach(async ({ page, baseURL }) => localOnly(page, baseURL));

test('home makes online services explicit, keeps both PDF directions and links all categories', async ({
  page,
}) => {
  await page.goto('/');
  await rejectFirst(page);
  await expect(page.locator('#testimonials-heading')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(
    /نرخ لحظه‌ای|بدون افت کیفیت|ثبت‌نام فقط برای ذخیره تاریخچه|همه چیز در همین صفحه می‌ماند/,
  );
  const grid = page.locator('section[aria-labelledby="quick-tools-heading"]');
  for (const category of getCategories()) {
    await expect(grid.locator(`a[href="/topics/${category.id}"]`).first()).toBeVisible();
  }
  const input = page.getByRole('combobox', { name: 'جستجوی ابزار' });
  for (const [query, path] of [
    ['عکس به پی‌دی‌اف', 'image-to-pdf'],
    ['PDF به عکس', 'pdf-to-image'],
  ] as const) {
    await input.fill(query);
    await expect(page.getByRole('option').first()).toHaveAttribute(
      'href',
      `/pdf-tools/convert/${path}`,
    );
  }
  await input.fill('عبارت تست ناموجود۹۹۹');
  await expect(
    page
      .getByRole('link', { name: /دسته‌بندی/ })
      .filter({ visible: true })
      .and(page.locator('a[href="/topics"]'))
      .first(),
  ).toBeVisible();
  await input.press('Escape');
  await input.fill('کدملی');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/validation-tools\/national-id$/);
  await expect(page.locator('main h1').first()).toBeVisible();
});

test('filter history follows the URL across reload and back without sharing search text', async ({
  page,
}) => {
  await page.goto('/tools?from=sample&category=finance-tools#list');
  await rejectFirst(page);
  const current = page.getByRole('navigation', { name: 'مسیر ناوبری' }).locator('[aria-current]');
  await expect(current).toHaveText('همه ابزارها');
  await expect(page.getByText(/آفلاین‌تضمینی|اجرای محلی فعال|بدون ثبت‌نام اجباری/)).toHaveCount(0);
  await expect(page.locator('main h1 + p')).toContainText('اینترنت، ورود یا اعتبار');
  const group = page.getByRole('navigation', { name: 'دسته‌بندی ابزارها' });
  const selected = (name: RegExp) => group.getByRole('button', { name, pressed: true });
  await expect(selected(/مالی/)).toBeVisible();
  await group.getByRole('button', { name: /همه ابزارها/ }).click();
  await expect(page).toHaveURL(/\/tools\?from=sample#list$/);
  await page.locator('#tools-search').fill('عکس به PDF');
  await expect(
    page.locator('main a[href="/pdf-tools/convert/image-to-pdf"]').first(),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/tools\?from=sample#list$/);
  await page.locator('#tools-search').clear();
  await group.getByRole('button', { name: /تصویر/ }).click();
  await expect(page).toHaveURL(/\/tools\?from=sample&category=image-tools#list$/);
  await page.reload();
  await expect(selected(/تصویر/)).toBeVisible();
  await page.goBack();
  await expect(selected(/همه ابزارها/)).toBeVisible();
  await expect(page).toHaveURL(/\/tools\?from=sample#list$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/tools\?from=sample&category=finance-tools#list$/);
  await expect(selected(/مالی/)).toBeVisible();
  const listed = page.getByRole('region', { name: 'فهرست ابزارها' }).getByRole('link');
  await expect(listed).toHaveCount(getCategoryDisplayEntries('finance-tools').length);
  await page.goForward();
  await expect(selected(/همه ابزارها/)).toBeVisible();
  await expect(page).toHaveURL(/\/tools\?from=sample#list$/);
  await expect(listed).toHaveCount(
    getCategories().reduce((n, c) => n + getCategoryDisplayEntries(c.id).length, 0),
  );
});

test('a guest can update analytics on return, including in an already open tab, with ads always denied', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(banner(page)).toBeVisible();
  expect(await consent(page)).toBeNull();
  const state = {
    version: 'v2',
    analytics_storage: true,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  };
  await banner(page).getByRole('button', { name: 'پذیرش همه کوکی‌ها' }).click();
  expect(await consent(page)).toEqual(state);
  await page.reload();
  await expect(
    page.getByRole('contentinfo').last().getByRole('link', { name: 'تنظیمات کوکی‌ها' }),
  ).toHaveAttribute('href', '/privacy#cookie-settings');
  await page.getByRole('contentinfo').last().getByRole('link', { name: 'تنظیمات کوکی‌ها' }).click();
  await expect(page).toHaveURL(/\/privacy#cookie-settings$/);
  const settings = (p: Page) => p.getByRole('region', { name: 'تنظیمات کوکی‌ها' });
  await expect(settings(page).getByRole('button', { name: /لغو رضایت تحلیل/ })).toBeVisible();
  const second = await context.newPage();
  await second.goto('/privacy');
  await expect(settings(second).getByRole('button', { name: /لغو رضایت تحلیل/ })).toBeVisible();
  await settings(page)
    .getByRole('button', { name: /لغو رضایت تحلیل/ })
    .click();
  await expect(settings(second).getByRole('status')).toContainText('غیرفعال');
  expect(await consent(second)).toEqual({ ...state, analytics_storage: false });
  await second.reload();
  await expect(settings(second).getByRole('status')).toContainText('غیرفعال');
  await expect(banner(second)).toHaveCount(0);
  await second.close();
});

test('category landings link their canonical child tools and preserve the resume redirect', async ({
  page,
}) => {
  for (const [category, path] of [
    ['text-tools', '/text-tools'],
    ['image-tools', '/image-tools'],
    ['writing-tools', '/writing-tools'],
    ['validation-tools', '/validation-tools'],
  ] as const) {
    expect((await page.goto(path))?.ok()).toBe(true);
    if (category === 'text-tools') await rejectFirst(page);
    const region = page.locator('main');
    const entries = getCategoryDisplayEntries(category).filter((t) => t.indexable);
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      await expect(region.locator(`a[href="${entry.path}"]`).first()).toBeVisible();
    }
    await expect(region.locator('a[href="/text-tools/resume-builder"]')).toHaveCount(0);
    await expect(region).not.toContainText(
      /تمام ابزارهای تصویر.*آفلاین|همه ابزارهای تصویر.*آفلاین/,
    );
  }
  await page.goto('/text-tools/resume-builder');
  await expect(page).toHaveURL(/\/career-tools\/resume-builder$/);
  await expect(page.locator('main h1').first()).toBeVisible();
});
for (const path of ['/blog', '/blog/free-llm-api']) {
  test(`blog discovery waits for navigation before fetching another post or taxonomy route from ${
    path
  }`, async ({ page }) => {
    const speculative: string[] = [];
    const capture = (request: Request) => {
      const url = new URL(request.url());
      const h = request.headers();
      if (
        (url.pathname === '/blog' || url.pathname.startsWith('/blog/')) &&
        (h['next-router-prefetch'] === '1' || h['next-router-segment-prefetch'])
      )
        speculative.push(url.pathname);
    };
    page.on('request', capture);
    await page.setViewportSize({ width: 1440, height: 930 });
    await page.goto(path);
    await rejectFirst(page);
    const main = page.locator('main');
    const first = main.locator('a[href^="/blog/"]:visible').first();
    await expect(first).toBeVisible();
    await expect(main.locator('h1').first()).toBeVisible();
    for (const fraction of [0, 0.5, 1]) {
      await page.evaluate(
        (f) =>
          window.scrollTo({
            top: f * document.documentElement.scrollHeight,
            behavior: 'instant',
          }),
        fraction,
      );
      await page.waitForTimeout(500);
    }
    await first.hover();
    await page.waitForTimeout(400);
    page.off('request', capture);
    expect(speculative).toEqual([]);
    const href = await first.getAttribute('href');
    expect(href).toMatch(/^\/blog\//);
    await first.click();
    await expect
      .poll(() => decodeURIComponent(new URL(page.url()).pathname))
      .toEqual(decodeURIComponent(href ?? ''));
    await expect(main.locator('h1').first()).toBeVisible();
    await page.goBack();
    await expect.poll(() => new URL(page.url()).pathname).toBe(path);
    await expect(first).toBeVisible();
  });
}

test('search category links wait for a click even after clearing the query', async ({ page }) => {
  const speculative: string[] = [];
  const categories = new Set(getCategories().map((category) => category.path));
  // The shared /tools destination also appears in the site navigation.
  categories.delete('/tools');
  const capture = (request: Request) => {
    const { pathname } = new URL(request.url());
    const headers = request.headers();
    if (
      categories.has(pathname) &&
      (headers['next-router-prefetch'] === '1' || headers['next-router-segment-prefetch'])
    )
      speculative.push(pathname);
  };
  expect(categories.has('/pdf-tools')).toBe(true);
  page.on('request', capture);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/search');
  await rejectFirst(page);
  const entry = page.locator('#search-input');
  await entry.fill('SAMPLE-EMPTY-99');
  await expect(page.locator('main a[href="/topics"]')).toBeVisible();
  await entry.clear();
  const link = page
    .getByRole('region', { name: 'ابزارها بر اساس دسته‌بندی' })
    .locator('a[href="/pdf-tools"]');
  await link.hover();
  await page.waitForTimeout(600);
  page.off('request', capture);
  expect(speculative).toEqual([]);
  await link.click();
  await expect(page).toHaveURL(/\/pdf-tools$/);
  await expect(page.locator('main h1').first()).toContainText(/PDF|پی‌دی‌اف/i);
  await page.goBack();
  await expect(page).toHaveURL(/\/search$/);
  await expect(link).toBeVisible();
});

for (const [path, selector, result] of [
  ['/search', '#search-input', 'main p[role=status] + div a'],
  ['/tools', '#tools-search', 'main [aria-label="فهرست ابزارها"] a'],
] as const) {
  test(`typing before hydration on ${path} filters the initial results without another key`, async ({
    page,
  }) => {
    let release!: () => void;
    const loading = new Promise<void>((resolve) => {
      release = resolve;
    });
    let scripts = 0;
    await page.route('**/_next/static/**', async (route) => {
      if (route.request().resourceType() === 'script') {
        scripts++;
        await loading;
      }
      await route.fallback();
    });
    const input = page.locator(selector);
    const query = 'کد ملی';
    try {
      await page.goto(path, { waitUntil: 'commit' });
      await expect(input).toBeVisible();
      await input.pressSequentially(query);
      await expect(input).toHaveValue(query);
      expect(scripts).toBeGreaterThan(0);
    } finally {
      release();
    }
    await rejectFirst(page);
    await expect(input).toHaveValue(query);
    const first = page.locator(result).first();
    await expect(first).toHaveAttribute('href', '/validation-tools/national-id');
    await input.fill('PDF به عکس');
    await expect(first).toHaveAttribute('href', '/pdf-tools/convert/pdf-to-image');
    await input.clear();
    await expect(input).toHaveValue('');
    expect(new URL(page.url()).search).toBe('');
  });

  test(`a blank search after Back stays empty on reload at ${path}`, async ({ page }) => {
    await page.goto(path);
    await rejectFirst(page);
    const field = page.locator(selector);
    const matches = page.locator(result);
    const originalCount =
      path === '/search'
        ? 0
        : getCategories().reduce((n, c) => n + getCategoryDisplayEntries(c.id).length, 0);
    await expect(matches).toHaveCount(originalCount);
    await field.pressSequentially('بازنشستگی');
    await expect(matches.first()).toHaveAttribute('href', '/tools/retirement-calculator');
    await matches.first().press('Enter');
    await expect(page.locator('#current-age')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new URL(path, page.url()).href);
    await expect(field).toHaveValue('');
    await expect(matches).toHaveCount(originalCount);
    await page.reload();
    await expect(field).toHaveValue('');
    await expect(matches).toHaveCount(originalCount);
    await expect(field).toHaveAttribute('autocomplete', 'off');
    await field.fill('کد ملی');
    await expect(matches.first()).toHaveAttribute('href', '/validation-tools/national-id');
  });
}
