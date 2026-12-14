import { expect, test } from '@playwright/test';

test('trust table distinguishes messages, errors and saved calculations', async ({ request }) => {
  const response = await request.get('/trust');
  expect(response.status()).toBe(200);
  const rows = (await response.text()).match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g) ?? [];
  const row = (label: string) => rows.find((html) => html.includes(label)) ?? '';
  expect(row('گفت‌وگوی هوش مصنوعی')).toContain('هنگام ارسال پیام');
  expect(row('خطاها</td>')).toContain('فقط خطاها');
  expect(row('داده‌های محاسباتی')).toContain('ذخیرهٔ اختیاری');
});

test('serves homepage identity and page schema before JavaScript runs', async ({ request }) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);
  const csp = response.headers()['content-security-policy'] ?? '';
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  const html = await response.text();
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((match) => /\btype="application\/ld\+json"/.test(match[1] ?? ''))
    .map((match) => ({ attributes: match[1] ?? '', data: JSON.parse(match[2] ?? '{}') }));

  for (const id of ['root-structured-data', 'home-json-ld']) {
    const matching = scripts.filter((script) => script.attributes.includes(`id="${id}"`));
    expect(matching, `${id} must appear once in the HTTP response`).toHaveLength(1);
    expect(matching[0]?.data['@context']).toBe('https://schema.org');
    expect(matching[0]?.attributes).toContain(`nonce="${nonce}"`);
  }
  expect(JSON.stringify(scripts)).toContain('github.com/alirezasafaei-dev/persiantoolbox');
});

test('serves one address-tool heading independently of its interactive component', async ({
  request,
}) => {
  const response = await request.get('/text-tools/address-fa-to-en');
  expect(response.status()).toBe(200);
  const html = await response.text();
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  expect(headings).toHaveLength(1);
  expect(headings[0]?.[1]).toBe('تبدیل آدرس فارسی به انگلیسی');
});

test.describe('Text tools guidance without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('describes the digit converter on the category page', async ({ page, baseURL }) => {
    const origin = new URL('/text-tools', baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const response = await page.goto('/text-tools', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /تبدیل رقم‌های فارسی، انگلیسی و عربی/,
    );
    const converter = page.locator('a[href="/text-tools/number-converter"]');
    await expect(converter).toBeVisible();
    await expect(converter).toContainText('تبدیل رقم‌ها بین فارسی، انگلیسی و عربی');
  });
});

test.describe('Structured breadcrumbs without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, category] of [
    ['/date-tools/date-difference', '/date-tools'],
    ['/date-tools/shamsi-gregorian', '/date-tools'],
    ['/pdf-tools/compress/compress-pdf', '/pdf-tools'],
    ['/tools/persian-ocr', '/image-tools'],
  ] as const) {
    test(`serves one structured breadcrumb trail for ${path}`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const nodes = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((scripts) =>
          scripts.flatMap((script) => {
            const schema = JSON.parse(script.textContent ?? '{}');
            return schema['@graph'] ?? [schema];
          }),
        );
      const trails = nodes.filter((node) => node['@type'] === 'BreadcrumbList');
      expect(trails).toHaveLength(1);
      const items = trails[0].itemListElement as Array<{ item: string; position: number }>;
      expect(items.map(({ item, position }) => [new URL(item).pathname, position])).toEqual([
        ['/', 1],
        [category, 2],
        [path, 3],
      ]);
      expect(nodes.some((node) => node['@type'] === 'SoftwareApplication')).toBe(true);
    });
  }
});

test.describe('Blog listings without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const path of ['/blog', '/blog/tag/PDF']) {
    test(`shows articles on ${path} without a loading boundary`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });

      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('article a[href^="/blog/"]:visible').first()).toBeVisible();
    });
  }
});

test.describe('Blog categories without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [alias, category, title] of [
    ['متنی', 'متن', 'نگارش'],
    ['ابزارها', 'ابزار', 'ابزارها'],
  ] as const) {
    test(`shows ${category} after redirecting the category alias ${alias}`, async ({
      page,
      request,
    }) => {
      const primary = `/blog/category/${encodeURIComponent(category)}`;
      const source = `/blog/category/${encodeURIComponent(alias)}`;
      const redirect = await request.get(source, { maxRedirects: 0 });
      expect(redirect.status()).toBe(308);
      const location = redirect.headers()['location'];
      expect(location).toBeTruthy();
      expect(new URL(location ?? '', redirect.url()).pathname).toBe(primary);

      const response = await page.goto(source, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(primary);
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    });
  }

  test('returns a 404 for an unknown blog category', async ({ request }) => {
    const response = await request.get('/blog/category/missing-category-seo-test');
    expect(response.status()).toBe(404);
  });
});

test.describe('Tool content without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of [
    '/career-tools/work-certificate',
    '/date-tools',
    '/date-tools/shamsi-gregorian',
    '/text-tools/address-fa-to-en',
    '/tools',
    '/tools/bonus-calculator',
    '/tools/hash-generator',
    '/tools/invoice-generator',
    '/tools/persian-ocr',
    '/tools/base64-tool',
    '/tools/json-formatter',
    '/validation-tools/bank-card',
  ]) {
    test(`shows the tool heading on ${path}`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const headings = page.locator('h1');
      await expect(headings).toHaveCount(1);
      await expect(headings).toBeVisible();
      await expect(headings).toHaveText(/\S/);
      await expect(page.getByRole('status', { name: 'در حال بارگذاری' })).toHaveCount(0);
    });
  }
});

test.describe('PDF navigation without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('links the PDF tools hub to the administrative guide', async ({ page, baseURL }) => {
    const origin = new URL('/pdf-tools', baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const response = await page.goto('/pdf-tools', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    const guide = page.getByRole('link', { name: 'راهنمای PDF برای کارهای اداری و استخدامی' });
    await expect(guide).toHaveAttribute('href', '/pdf-tools/uses');
    await guide.click();
    await expect(page).toHaveURL(/\/pdf-tools\/uses$/);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'ابزارهای PDF برای کارهای اداری و استخدامی',
      }),
    ).toBeVisible();
  });
});

test('makes the formal letter guide available and emits one breadcrumb', async ({
  request,
  page,
}) => {
  const path = '/writing-tools/formal-letter';
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('راهنمای نوشتن و دریافت نامه اداری');

  await page.goto(path);
  await expect(
    page.getByRole('heading', { name: 'راهنمای نوشتن و دریافت نامه اداری' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'چه خروجی‌هایی در دسترس است؟' })).toBeVisible();
  await expect(page.getByText('فایل HTML رایگان واترمارک دارد.', { exact: false })).toBeVisible();
  const schemas = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? '{}')));
  expect(schemas.filter((schema) => schema['@type'] === 'BreadcrumbList')).toHaveLength(1);
});

test.describe('Formal letter without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the formal letter heading and guide while the form loads', async ({
    page,
    baseURL,
  }) => {
    const path = '/writing-tools/formal-letter';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(
      page.getByRole('heading', { level: 1, name: 'نامه اداری', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'راهنمای نوشتن و دریافت نامه اداری' }),
    ).toBeVisible();
  });
});

test.describe('Contextual next steps without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const [source, target, label] of [
    ['/market', '/developers/api/market', 'مستندات API نرخ‌های مرجع'],
    [
      '/tools/invoice-generator',
      '/business-tools/document-studio?type=receipt',
      'ساخت رسید دریافت وجه',
    ],
    ['/career-tools/work-certificate', '/writing-tools/formal-letter', 'نوشتن درخواست صدور گواهی'],
  ] as const) {
    test(`links from ${source} to ${target}`, async ({ page, baseURL, request }) => {
      const origin = new URL(source, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(source, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const link = page.getByRole('link', { name: label, exact: true });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', target);
      expect((await request.get(target, { maxRedirects: 0 })).status()).toBe(200);
    });
  }
});
