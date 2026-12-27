import { attribute, elementText, htmlElements } from '@/lib/seo-markup';
import { expect, test } from '@playwright/test';

test('trust table distinguishes messages, errors and saved calculations', async ({ request }) => {
  const response = await request.get('/trust');
  expect(response.status()).toBe(200);
  const rows = (await response.text()).match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g) ?? [];
  const row = (label: string) => rows.find((html) => html.includes(label)) ?? '';
  expect(row('گفت‌وگوی هوش مصنوعی')).toContain('هنگام ارسال پیام');
  expect(row('خطاها</td>')).toContain('فقط خطاها');
  expect(row('داده‌های محاسباتی')).toContain('ذخیرهٔ اختیاری');
  expect(row('رویدادهای تحلیلی')).toContain('با رضایت');
  expect(row('رویدادهای تحلیلی')).toContain('Google Analytics');
});

test('explains optional analytics without promising controls on the ads page', async ({ page }) => {
  await page.goto('/trust', { waitUntil: 'domcontentloaded' });
  const section = page.locator('section').filter({ hasText: 'تحلیل‌گر و رضایت' }).last();
  await expect(section).toContainText('فقط با رضایت شما');
  await expect(section).toContainText('Google Analytics');
  await expect(section).toContainText('رد همه');
  await expect(section).not.toContainText('قابل لغو در هر زمان از صفحه');
  await expect(page.locator('main')).not.toContainText('مرورگر فقط با API سایت');
});

test('serves homepage identity and page schema before JavaScript runs', async ({ request }) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);
  const csp = response.headers()['content-security-policy'] ?? '';
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  const html = await response.text();
  const scripts = htmlElements(html, ['script'])
    .filter((script) => attribute(script, 'type') === 'application/ld+json')
    .map((script) => ({
      id: attribute(script, 'id'),
      nonce: attribute(script, 'nonce'),
      data: JSON.parse(elementText(script)),
    }));

  for (const id of ['root-structured-data', 'home-json-ld']) {
    const matching = scripts.filter((script) => script.id === id);
    expect(matching, `${id} must appear once in the HTTP response`).toHaveLength(1);
    expect(matching[0]?.data['@context']).toBe('https://schema.org');
    expect(matching[0]?.nonce).toBe(nonce);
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

test.describe('Date guidance without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of [
    '/date-tools',
    '/blog/2026-06-03-date-tools-complete',
    '/blog/2026-06-05-date-tools-pillar',
    '/blog/2026-06-23-age-calculator-guide',
    '/blog/2026-06-24-persian-calendar-guide',
    '/blog/2026-06-28-date-tools-complete-guide',
    '/blog/2026-07-20-persiantoolbox-100-free-persian-tools',
  ]) {
    test(`matches visible questions to one FAQ graph on ${path}`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const main = page.locator('main');
      const nodes = (
        await page.locator('script[type="application/ld+json"]').allTextContents()
      ).flatMap((text) => {
        const data = JSON.parse(text);
        return data['@graph'] ?? [data];
      });
      const faq = nodes.filter((node) => node['@type'] === 'FAQPage');
      expect(faq).toHaveLength(1);
      const entries = faq[0].mainEntity;
      expect(entries.length).toBeGreaterThan(0);
      if (path === '/date-tools') {
        await expect(page.locator('meta[name="description"]')).not.toHaveAttribute(
          'content',
          /تبدیل تاریخ شمسی، میلادی و قمری/,
        );
        await expect(main.locator('details > summary')).toHaveCount(entries.length);
        await expect(main.getByRole('link', { name: 'شروع بررسی تعطیلات رسمی' })).toHaveAttribute(
          'href',
          '/date-tools/holiday-checker',
        );
      } else {
        await expect(main.getByRole('heading', { name: /س[ؤو]الات متداول/ })).toHaveCount(1);
      }
      for (const item of entries) {
        const question = main.getByText(item.name, { exact: true });
        await expect(question).toBeVisible();
        if (path === '/date-tools') await question.press('Enter');
        await expect(main.getByText(item.acceptedAnswer.text, { exact: true })).toBeVisible();
      }
    });
  }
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
    ['/date-tools/persian-calendar', '/date-tools'],
    ['/date-tools/shamsi-gregorian', '/date-tools'],
    ['/pdf-tools/compress/compress-pdf', '/pdf-tools'],
    ['/tools/persian-ocr', '/image-tools'],
    ['/date-tools/holiday-checker', '/date-tools'],
    ['/image-tools/resize-image', '/image-tools'],
    ['/loan', '/tools'],
    ['/pdf-tools/split/split-pdf', '/pdf-tools'],
    ['/text-tools/word-counter', '/text-tools'],
    ['/tools/hash-generator', '/text-tools'],
    ['/validation-tools/national-id', '/validation-tools'],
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
      const navigation = page.getByRole('navigation', { name: 'مسیر ناوبری' });
      await expect(navigation).toHaveCount(1);
      await expect(navigation).toBeVisible();
      await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
      expect(
        await navigation
          .getByRole('link')
          .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
      ).toEqual(['/', category]);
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

test('keeps Persian calendar schema accurate after hydration', async ({ page }) => {
  await page.goto('/date-tools/persian-calendar', { waitUntil: 'load' });
  const previous = page.getByRole('button', { name: 'ماه قبل' });
  const month = previous.locator('xpath=following-sibling::span[1]');
  const current = await month.innerText();
  await previous.click();
  await expect(month).not.toHaveText(current);

  const types = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.flatMap((script) => {
      const schema = JSON.parse(script.textContent ?? '{}');
      return (schema['@graph'] ?? [schema]).flatMap(
        (node: { '@type': string | string[] }) => node['@type'],
      );
    }),
  );
  expect(types).not.toContain('HowTo');
  expect(types.filter((type) => type === 'BreadcrumbList')).toHaveLength(1);
});

test.describe('Persian calendar after hydration', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('keeps the Tehran answer distinct from the device at Nowruz', async ({ page, baseURL }) => {
    const path = '/date-tools/persian-calendar';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.setViewportSize({ width: 320, height: 850 });
    await page.clock.setFixedTime(new Date('2026-03-20T20:31:00Z'));
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const answer = page.locator('main time');
    const current = page.locator('main [aria-current="date"]');
    await expect(answer).toHaveAttribute('datetime', '2026-03-21');
    await expect(answer).toContainText('شنبه ۱ فروردین ۱۴۰۵');
    await expect(current).toHaveText('۲۹');
    const year = page.getByLabel('سال تقویم');
    await year.fill('۳۱۷۸');
    await page.getByRole('button', { name: 'نمایش ماه' }).click();
    await expect(year).toBeFocused();
    await expect(year).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('main [role="alert"]')).toBeVisible();
    await page.getByRole('button', { name: 'نمایش امروز تهران' }).click();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);
    await expect(year).toHaveValue('1405');
    await expect(current).toHaveText('۱');
    await page.getByRole('button', { name: 'ماه بعد' }).click();
    await expect(current).toHaveCount(0);
    await expect(answer).toHaveAttribute('datetime', '2026-03-21');
    await page.getByRole('button', { name: 'نمایش امروز دستگاه' }).click();
    await expect(current).toHaveText('۲۹');
    await expect(page.locator('main')).toContainText('۲۹ اسفند ۱۴۰۴');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    expect(errors).toEqual([]);
  });

  test('advances the Tehran answer at Nowruz without resetting a selected month or pending jump', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 850 });
    await page.clock.install({ time: new Date('2026-03-20T20:28:00Z') });
    await page.goto('/date-tools/persian-calendar');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const time = page.locator('main time');
    const year = page.getByLabel('سال تقویم');
    const month = page.getByLabel('ماه تقویم');
    const show = page.getByRole('button', { name: 'نمایش ماه' });
    await expect(time).toHaveAttribute('datetime', '2026-03-20');
    await expect(time).toContainText('جمعه ۲۹ اسفند ۱۴۰۴');
    await year.fill('۱۴۰۳');
    await month.selectOption('12');
    await show.click();
    await expect(page.getByText('اسفند 1403', { exact: true })).toBeVisible();
    await expect(page.getByText('۳۰', { exact: true })).toBeVisible();
    await year.fill('١٤٠٢');
    await month.selectOption('4');
    const remaining = Date.parse('2026-03-20T20:30:01Z') - (await page.evaluate(() => Date.now()));
    expect(remaining).toBeGreaterThan(0);
    await page.clock.fastForward(remaining);
    await expect(time).toHaveAttribute('datetime', '2026-03-21');
    await expect(time).toContainText('شنبه ۱ فروردین ۱۴۰۵');
    await expect(page.getByText('اسفند 1403', { exact: true })).toBeVisible();
    await expect(year).toHaveValue('١٤٠٢');
    await expect(month).toHaveValue('4');
    await year.press('Enter');
    await expect(page.getByText('تیر 1402', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'امروز', exact: true }).click();
    await expect(page.locator('main [aria-current="date"]')).toHaveText('۲۹');
  });
});

test.describe('Persian calendar navigation without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('serves the current Tehran date as readable HTML even without the browser clock', async ({
    page,
  }) => {
    const dateInTehran = () =>
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Tehran',
        calendar: 'gregory',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    const before = dateInTehran();
    const response = await page.goto('/date-tools/persian-calendar', {
      waitUntil: 'domcontentloaded',
    });
    expect(response?.status()).toBe(200);
    expect(response?.headers()['cache-control']).toContain('no-store');
    expect(response?.headers()['cdn-cache-control']).toBe('no-store');
    expect(response?.headers()['surrogate-control']).toBe('no-store');
    await expect(page.getByLabel('سال تقویم')).toBeDisabled();
    await expect(page.getByLabel('ماه تقویم')).toBeDisabled();
    const day = page.locator('main time');
    await expect(day).toHaveCount(1);
    await expect(day).toBeVisible();
    expect([before, dateInTehran()]).toContain(await day.getAttribute('datetime'));
    await expect(day).toHaveText(/[۰-۹]{1,2} .+ [۰-۹]{4}.*برابر با [۰-۹]{1,2} .+ [۰-۹]{4}/);
    await expect(page.locator('main [aria-current="date"]')).toHaveCount(1);
  });

  test('links the calendar to the separate date converter', async ({ page, baseURL }) => {
    const path = '/date-tools/persian-calendar';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    expect((await page.goto(path, { waitUntil: 'domcontentloaded' }))?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const link = page.getByRole('link', { name: 'تبدیل تاریخ شمسی و میلادی', exact: true });
    await expect(link).toHaveAttribute('href', '/date-tools/shamsi-gregorian');
    await expect(link).toHaveCSS('text-decoration-line', 'underline');
    await link.click();
    await expect(page).toHaveURL(new URL('/date-tools/shamsi-gregorian', origin).href);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

test('tax guidance has one breadcrumb and the three visible HowTo steps', async ({
  page,
  baseURL,
}) => {
  const origin = new URL('/tools/tax-calculator', baseURL).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await page.goto('/tools/tax-calculator', { waitUntil: 'domcontentloaded' });
  const trail = page.getByRole('navigation', { name: 'مسیر ناوبری' });
  await expect(trail).toHaveCount(1);
  await expect(trail.locator('[aria-current="page"]')).toContainText('مالیات');
  const howTo = page.locator('script#tax-calculator-howto');
  await expect(howTo).toHaveCount(1);
  const steps = JSON.parse((await howTo.textContent()) ?? '{}').step;
  expect(steps).toHaveLength(3);
  for (const step of steps) {
    await expect(page.getByText(step.text, { exact: true })).toBeVisible();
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
      await expect(page.getByRole('combobox', { name: 'مرتب‌سازی مقاله‌ها' })).toHaveValue(
        'newest',
      );
      await expect(page.getByRole('combobox', { name: 'سطح دشواری مقاله‌ها' })).toHaveValue('all');
      await expect(page.getByRole('button', { name: 'نمایش شبکه‌ای مقاله‌ها' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(page.getByRole('button', { name: 'نمایش فهرستی مقاله‌ها' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 390, 412]) {
        await page.setViewportSize({ width, height: 844 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
      }
    });
  }
});

test.describe('Processing claims after hydration', () => {
  for (const path of [
    '/business-tools/document-studio',
    '/career-tools/employment-contract',
    '/career-tools/resume-builder',
    '/contract-tools/lease-agreement',
    '/contract-tools/sale-agreement',
    '/contract-tools/salon-contract',
    '/contract-tools/vehicle-sale',
    '/writing-tools/persian-writing-studio',
  ]) {
    test(`qualifies network access on ${path}`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('body')).not.toContainText('بدون نیاز به سرور');
      await expect(page.locator('body')).toContainText('مرورگر');
      const types = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((scripts) =>
          scripts.flatMap((script) => {
            const node = JSON.parse(script.textContent ?? '{}');
            return (node['@graph'] ?? [node]).map((item: Record<string, unknown>) => item['@type']);
          }),
        );
      expect(types.filter((type) => type === 'BreadcrumbList')).toHaveLength(1);
      expect(types.filter((type) => type === 'FAQPage')).toHaveLength(1);
    });
  }
});

test.describe('Processing disclosures without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const [path, count] of [
    ['/trust', 3],
    ['/business-tools/document-studio', 5],
    ['/career-tools/work-certificate', 4],
    ['/career-tools/employment-contract', 4],
    ['/career-tools/resume-builder', 4],
    ['/contract-tools/lease-agreement', 4],
    ['/contract-tools/sale-agreement', 4],
    ['/contract-tools/salon-contract', 3],
    ['/contract-tools/vehicle-sale', 3],
    ['/writing-tools/persian-writing-studio', 3],
  ] as const) {
    test(`matches the visible answers and one breadcrumb on ${path}`, async ({ page, baseURL }) => {
      const origin = new URL(path, baseURL).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      const schemas = (
        await page.locator('script[type="application/ld+json"]').allTextContents()
      ).flatMap((text) => {
        const node = JSON.parse(text);
        return node['@graph'] ?? [node];
      });
      expect(schemas.filter((node) => node['@type'] === 'BreadcrumbList')).toHaveLength(1);
      const faq = schemas.filter((node) => node['@type'] === 'FAQPage');
      expect(faq).toHaveLength(1);
      expect(faq[0].mainEntity).toHaveLength(count);
      if (path === '/business-tools/document-studio') {
        await expect(
          page.getByText('پیش‌نویس من کجا ذخیره می‌شود؟', { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText('هزینه خروجی حرفه‌ای چقدر است؟', { exact: true }),
        ).toBeVisible();
      }
      for (const item of faq[0].mainEntity) {
        const question = page.getByText(item.name, { exact: true });
        await expect(question).toBeVisible();
        await question.press('Enter');
        await expect(page.getByText(item.acceptedAnswer.text, { exact: true })).toBeVisible();
      }
    });
  }
});

test.describe('National ID guide without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('explains why the example fails and links to the validator', async ({ page }) => {
    const response = await page.goto('/blog/2026-06-17-national-id-validation-complete-guide', {
      waitUntil: 'domcontentloaded',
    });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/رقم کنترلی مورد انتظار ۹ است/)).toContainText(
      'این نمونه از نظر ساختاری نامعتبر است',
    );
    await expect(
      page.getByRole('link', { name: 'ابزار اعتبارسنجی کد ملی', exact: true }),
    ).toHaveAttribute('href', '/validation-tools/national-id');
  });
});

test.describe('Digit converter guide without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('links the converter and its guide in both directions', async ({ page, baseURL }) => {
    const tool = '/text-tools/number-converter';
    const guide = '/blog/2026-06-18-number-converter-guide';
    const origin = new URL(tool, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    expect((await page.goto(tool, { waitUntil: 'domcontentloaded' }))?.status()).toBe(200);
    const link = page.getByRole('link', { name: 'راهنمای تبدیل رقم‌ها و حفظ صفرهای ابتدایی' });
    await expect(link).toHaveAttribute('href', guide);
    const breadcrumbs = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) =>
        scripts
          .flatMap((script) => {
            const schema = JSON.parse(script.textContent ?? '{}');
            return schema['@graph'] ?? [schema];
          })
          .filter((schema) => schema['@type'] === 'BreadcrumbList'),
      );
    expect(breadcrumbs).toHaveLength(1);
    await link.click();
    await expect(page).toHaveURL(new URL(guide, origin).href);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('link', { name: 'تبدیل اعداد', exact: true })).toHaveAttribute(
      'href',
      tool,
    );
    await expect(page.getByRole('heading', { name: /تبدیل رقم‌های عربی/ })).toBeVisible();
  });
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
