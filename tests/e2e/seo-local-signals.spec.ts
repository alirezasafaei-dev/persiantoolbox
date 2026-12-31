import { attribute, htmlElements, elementText } from '@/lib/seo-markup';
import { expect, test, type Page } from '@playwright/test';

const sample = 'https://seo.example.invalid/fixture';
const link = `<link rel="canonical" href="${sample}">`;
const pageHtml = 'کد HTML صفحه';
const go = async (page: Page, slug: string) => {
  await page.goto(`/seo-tools/${slug}`);
  await page.getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
  const main = page.locator('main');
  return {
    main,
    field: (label: string) => main.getByLabel(label, { exact: true }),
    submit: (name: string) => main.getByRole('button', { name, exact: true }).click(),
  };
};
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 840 } });
test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL ?? '');
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
  await page.context().route('**/*', (route) => {
    const req = route.request(),
      u = new URL(req.url());
    const identifier = 'seo.example.invalid';
    const sent = (
      u.hostname +
      decodeURIComponent(u.pathname + u.search) +
      (req.postData() ?? '')
    ).includes(identifier);
    if (sent) throw new Error('A synthetic input would have been sent off the page');
    if (u.origin !== local.origin || !['GET', 'HEAD'].includes(req.method())) return route.abort();
    return route.continue();
  });
});
test.afterEach(async ({ page }) => {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
});

test('manual index hints distinguish Persian errors, missing evidence and noindex', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'indexability-checker');
  await field(pageHtml).fill(link);
  for (const [code, outcome] of [
    ['۴۰۴', 'غیرقابل ایندکس'],
    ['abc', 'نامشخص'],
    ['۲۰۰', 'قابل ایندکس'],
  ] as const) {
    await field('کد وضعیت HTTP').fill(code);
    await expect(main.getByText(/^وضعیت:/)).toHaveCount(0);
    await submit('بررسی');
    await expect(main.getByText(`وضعیت: ${outcome}`, { exact: true })).toBeVisible();
  }
  await field('هدر X-Robots-Tag').fill('noindex');
  await submit('بررسی');
  await expect(main.getByText(/غیرقابل ایندکس/)).toBeVisible();
});

test('a redirect loop and a successful one-hop chain produce distinct outcomes', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'redirect-checker');
  for (const i of [1, 2]) {
    await field(`آدرس URL مرحله ${i}`).fill(sample);
    await field(`کد وضعیت مرحله ${i}`).fill('۳۰۱');
  }
  await submit('تحلیل زنجیره');
  await expect(main).toContainText('حلقه');
  await expect(main).not.toContainText('زنجیره به نظر مناسب است');
  await field('آدرس URL مرحله 2').fill(`${sample}-next`);
  await field('کد وضعیت مرحله 2').fill('۲۰۰');
  await submit('تحلیل زنجیره');
  await expect(main).toContainText(/تعداد پرش:\s*[۱1]/);
  await expect(main).not.toContainText(/حلقه.*شناسایی شد/);
});

test('sitemap inspection reports a missing location and impossible dates separately from syntax', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'sitemap-checker');
  const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${
    sample
  }</loc><lastmod>2026-99-99</lastmod></url><url/><url><loc>${
    sample
  }</loc></url><url><loc>/relative</loc></url></urlset>`;
  await field('محتوای sitemap.xml').fill(xml);
  await submit('تحلیل');
  for (const expected of [
    'تعداد URL: 4',
    'XML معتبر: بله',
    'lastmod',
    '2026-99-99',
    'loc',
    'تکراری',
  ])
    await expect(main).toContainText(expected);
  await field('محتوای sitemap.xml').fill(`<other><loc>${sample}</loc></other>`);
  await submit('تحلیل');
  await expect(main).toContainText(/urlset/);
  await expect(main).not.toContainText('تعداد URL: 4');
});

test('canonical outside head and two conflicting signals cannot look self-referential', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'canonical-checker');
  await field('آدرس URL صفحه').fill(sample);
  await field(pageHtml).fill(`<body>${link}</body>`);
  await submit('بررسی');
  await expect(main).toContainText('تعداد canonical: 0');
  await expect(main).toContainText(/خارج از head/);
  await expect(main).not.toContainText('خودارجاع: بله');
  await field(pageHtml).fill(`<head>${link}${link.replace(sample, `${sample}-other`)}</head>`);
  await submit('بررسی');
  await expect(main).toContainText('تعداد canonical: 2');
  await expect(main).toContainText(`${sample}-other`);
  await expect(main).toContainText(/متعارض|تعارض/);
  await expect(main).not.toContainText('خودارجاع: بله');
});

test('social tags reveal empty values, duplicates, image, URL and card issues together', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'open-graph-checker');
  await field(pageHtml).fill(
    '<meta property="og:title" content=""><meta property="og:title" content="خبر"><meta property="og:image" content="/x.png"><meta name="twitter:card" content="other">',
  );
  await submit('بررسی تگ‌ها');
  for (const expected of ['og:url', 'og:type', 'og:image', 'twitter:card', 'خالی', 'تکراری'])
    await expect(main).toContainText(expected);
  await expect(main).not.toContainText('missing required: هیچ');
});
test('robots tester evaluates the requested path and reports a malformed sitemap', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'robots-txt-checker');
  await field('محتوای robots.txt').fill(
    'User-agent: *\nDisallow: /\nAllow: /public\nSitemap: /sitemap.xml',
  );
  await field('مسیر آزمایشی').fill('/public/item');
  await submit('تحلیل');
  await expect(main).toContainText('دسترسی مجاز');
  await expect(main).toContainText(/Sitemap.*نامعتبر/);
  await expect(main).not.toContainText('کل سایت را بلاک می‌کند');
  await field('مسیر آزمایشی').fill('/private');
  await submit('تحلیل');
  await expect(main).toContainText('دسترسی مسدود');
  await expect(main).not.toContainText('دسترسی مجاز');
});
test('local link analysis distinguishes internal URLs and unresolvable local targets', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'broken-link-checker');
  await field('آدرس URL صفحه').fill(sample);
  await field(pageHtml).fill(
    `<p id="here"></p><a href="${
      sample
    }/next">پیوند</a><a href="#here">خوب</a><a href="#missing">بد</a><a href="tel:">تلفن</a><a href="mailto:">نامه</a>`,
  );
  await submit('استخراج و دسته‌بندی');
  await expect(main).toContainText('تعداد کل لینک: 5');
  await expect(main.getByRole('listitem').filter({ hasText: `${sample}/next` })).toContainText(
    'داخلی',
  );
  for (const h of ['#missing', 'tel:', 'mailto:'])
    await expect(main.getByRole('listitem').filter({ hasText: h })).toContainText(
      /نیافت|پیدا نشد|خالی|نامعتبر/,
    );
  await expect(main.getByRole('listitem').filter({ hasText: '#here' })).not.toContainText(
    /پیدا نشد|نامعتبر/,
  );
});
test('headings include the empty heading but ignore commented markup', async ({ page }) => {
  const { main, field, submit } = await go(page, 'heading-structure-checker');
  await field(pageHtml).fill('<h1>عنوان</h1><h3>پرش</h3><h1></h1><!--<h2>پنهان</h2>-->');
  await submit('تحلیل ساختار');
  await expect(main).toContainText(/H1\s*:\s*2/);
  await expect(main).toContainText('خالی');
  await expect(main).toContainText('H2');
  await expect(field(pageHtml)).toHaveValue(
    '<h1>عنوان</h1><h3>پرش</h3><h1></h1><!--<h2>پنهان</h2>-->',
  );
  await expect(main).not.toContainText('پنهان', { useInnerText: true });
  const report = main.getByRole('region', { name: 'نتیجه' });
  await expect(report).not.toContainText('پنهان');
  await expect(report).toContainText(/H2\s*:\s*0/);
  await expect(report).toContainText('پرش از سطح H2');
});

test('FAQ output requires complete pairs and is invalidated on every edit', async ({ page }) => {
  const { main, field, submit } = await go(page, 'faq-schema-generator');
  const json = main.locator('pre'),
    copy = main.getByRole('button', { name: /کپی/ });
  const answer = 'عبارت </script> و "نمونه"\nدوم & سوم';
  await field('سوال 1').fill('چه زمانی؟');
  await field('پاسخ سوال 1').fill(answer);
  await submit('تولید JSON-LD');
  const output = await json.innerText();
  expect(output).not.toContain('<');
  expect(JSON.parse(output)).toMatchObject({
    '@type': 'FAQPage',
    mainEntity: [{ name: 'چه زمانی؟', acceptedAnswer: { text: answer } }],
  });
  await field('سوال 1').fill('چه روزی؟');
  await expect(json).toHaveCount(0);
  await expect(copy).toHaveCount(0);
  await submit('تولید JSON-LD');
  expect(JSON.parse(await json.innerText()).mainEntity[0].name).toBe('چه روزی؟');
  await main.getByRole('button', { name: /افزودن سوال/ }).click();
  await expect(copy).toHaveCount(0);
  await field('سوال 2').fill('هزینه؟');
  await submit('تولید JSON-LD');
  await expect(field('پاسخ سوال 2')).toBeFocused();
  await expect(field('پاسخ سوال 2')).toHaveAttribute('aria-invalid', 'true');
  await expect(main.getByRole('alert')).toBeVisible();
  await expect(json).toHaveCount(0);
  await field('پاسخ سوال 2').fill('نمونه');
  await submit('تولید JSON-LD');
  expect(JSON.parse(await json.innerText()).mainEntity).toHaveLength(2);
  await main.getByRole('button', { name: /حذف.*2/ }).click();
  await expect(json).toHaveCount(0);
  await submit('ریست');
  await expect(field('سوال 1')).toHaveValue('');
});

test('HowTo requires two steps and discards stale actions after reset', async ({ page }) => {
  const { main, field, submit } = await go(page, 'howto-schema-generator');
  await field('عنوان راهنما').fill('چای');
  await field('مرحله 1').fill('آب را بجوشانید');
  await submit('تولید JSON-LD');
  await expect(field('مرحله 2')).toBeFocused();
  await expect(main.getByRole('alert')).toContainText(/دو|۲/);
  await field('مرحله 2').fill('چای را دم کنید');
  await submit('تولید JSON-LD');
  const output = main.locator('pre');
  expect(JSON.parse(await output.innerText()).step).toMatchObject([
    { position: 1, text: 'آب را بجوشانید' },
    { position: 2, text: 'چای را دم کنید' },
  ]);
  await field('مرحله 1').fill('آب آماده کنید');
  await expect(output).toHaveCount(0);
  await expect(main.getByRole('button', { name: /کپی/ })).toHaveCount(0);
  await submit('تولید JSON-LD');
  expect(JSON.parse(await output.innerText()).step[0].text).toBe('آب آماده کنید');
  await submit('ریست');
  await expect(output).toHaveCount(0);
});

test('partial local business data survives without a street and invalid optional fields block export', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'local-business-schema-generator');
  await field('نام کسب‌وکار').fill('فروشگاه آزمایشی');
  await field('شهر').fill('شهر نمونه');
  await field('کد پستی').fill('۰۱۲۳۴۵۶۷۸۹');
  await field('ساعات کاری').fill('Mo-Fr ۰۹:۰۰-۱۸:۰۰');
  await submit('تولید JSON-LD');
  const pre = main.locator('pre');
  expect(JSON.parse(await pre.innerText())).toMatchObject({
    '@type': 'LocalBusiness',
    address: { '@type': 'PostalAddress', postalCode: '0123456789', addressLocality: 'شهر نمونه' },
    openingHours: 'Mo-Fr 09:00-18:00',
  });
  for (const [label, bad] of [
    ['آدرس وبسایت', 'not a URL'],
    ['شماره تلفن', 'abc'],
    ['کد پستی', '۱'],
    ['ساعات کاری', '25:90-15:00'],
  ] as const) {
    await field(label).fill(bad);
    await expect(pre).toHaveCount(0);
    await submit('تولید JSON-LD');
    await expect(field(label)).toBeFocused();
    await expect(field(label)).toHaveAttribute('aria-invalid', 'true');
    await expect(main.getByRole('alert')).toBeVisible();
    await expect(main.getByRole('button', { name: /کپی/ })).toHaveCount(0);
    await field(label).fill('');
    await submit('تولید JSON-LD');
    await expect(pre).toBeVisible();
  }
});

test('descriptions state length limits honestly and edits clear prior suggestions', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'meta-description-generator');
  await field('موضوع یا عنوان صفحه').fill('وام');
  await submit('تولید پیشنهادها');
  const copy = main.getByRole('button', { name: 'کپی', exact: true });
  await expect(copy).toHaveCount(3);
  await expect(main).not.toContainText('پیشنهادهای تمیز ۱۲۰-۱۶۰ کاراکتری');
  await field('کلمه کلیدی اصلی').fill('نمونه');
  await expect(copy).toHaveCount(0);
  await submit('تولید پیشنهادها');
  await expect(copy).toHaveCount(3);
  await submit('پاک کردن');
  await expect(copy).toHaveCount(0);
});

test('a punctuation-only title is not a valid new analysis', async ({ page }) => {
  const { main, field, submit } = await go(page, 'seo-title-analyzer');
  await field('عنوان صفحه').fill('بررسی كتاب برای دانشجویان');
  await field('کلمه کلیدی اصلی').fill('کتاب');
  await submit('تحلیل');
  await expect(main.getByRole('button', { name: 'کپی عنوان' })).toBeEnabled();
  await field('عنوان صفحه').fill('!!! '.repeat(12));
  await expect(main.getByRole('button', { name: 'کپی عنوان' })).toHaveCount(0);
  await submit('تحلیل');
  await expect(field('عنوان صفحه')).toHaveAttribute('aria-invalid', 'true');
  await expect(main.getByRole('alert')).toBeVisible();
  await expect(main.getByRole('button', { name: 'کپی عنوان' })).toHaveCount(0);
});

test('the preview refuses malformed URL text, then recovers and clears', async ({ page }) => {
  const { main, field, submit } = await go(page, 'google-snippet-preview');
  await field('URL').fill('not-a-url');
  await expect(main.getByRole('alert')).toBeVisible();
  await expect(field('URL')).toHaveAttribute('aria-invalid', 'true');
  await expect(main.getByText('not-a-url', { exact: true })).toHaveCount(0);
  await field('URL').fill(sample);
  await expect(main.getByRole('alert')).toHaveCount(0);
  await field('عنوان').fill('خانواده 👨‍👩‍👧‍👦');
  await expect(main).toContainText(/طول:\s*[9۹]\s*کاراکتر/);
  await submit('پاک کردن');
  await expect(field('URL')).toHaveValue('');
  await expect(field('عنوان')).toHaveValue('');
});

test('letter-bearing words, half-spaces and punctuation count consistently in both tools', async ({
  page,
}) => {
  const { main, field, submit } = await go(page, 'persian-keyword-density-checker');
  const text = 'کتاب کتابخانه كِتاب، می‌روم 😊 ۱۲۳';
  await field('متن فارسی').fill(text);
  await field('کلمه کلیدی هدف').fill('کتاب');
  await submit('محاسبه چگالی');
  await expect(main).toContainText(/کل کلمات:\s*[4۴]/);
  await expect(main).toContainText(/(50|۵۰)[٪%].*[2۲] بار/);
  await field('کلمه کلیدی هدف').fill('کتاب میوه');
  await expect(main).not.toContainText(/کل کلمات:/);
  await submit('محاسبه چگالی');
  await expect(main).toContainText(/[0۰][٪%].*[0۰] بار/);
  await page.goto('/text-tools/word-counter');
  const counter = main.getByLabel('ورودی متن برای شمارش', { exact: true });
  await counter.fill(text);
  const value = (label: string) =>
    main.getByText(label, { exact: true }).locator('xpath=preceding-sibling::*[1]');
  await expect(value('کلمات')).toHaveText('۴');
  await counter.fill('؟! ، ؛');
  await expect(value('کلمات')).toHaveText('۰');
  await counter.fill('👨‍👩‍👧‍👦');
  await expect(value('کاراکترها')).toHaveText('۱');
  await expect(value('جملات')).toHaveText('۰');
  await counter.fill('اندازه ۳.۱۴ است. بعدی 3.5 بود!');
  await expect(value('جملات')).toHaveText('۲');
});

test('link tool declares local-only analysis in the server HTML and sharing metadata', async ({
  request,
}) => {
  const route = '/seo-tools/broken-link-checker';
  const response = await request.get(route);
  expect(response.ok()).toBe(true);
  const elements = htmlElements(await response.text(), ['title', 'meta', 'link', 'h1']);
  for (const tag of ['title', 'h1']) {
    const nodes = elements.filter(
      (t) => t.tagName === tag && t.namespaceURI === 'http://www.w3.org/1999/xhtml',
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0] && elementText(nodes[0])).toContain('تحلیل لینک');
  }
  const metadata = (key: string) =>
    elements
      .filter(
        (t) => t.tagName === 'meta' && (attribute(t, 'property') ?? attribute(t, 'name')) === key,
      )
      .map((t) => attribute(t, 'content'));
  for (const name of ['og:title', 'twitter:title']) {
    expect(metadata(name)).toHaveLength(1);
    expect(metadata(name)[0]).toContain('تحلیل لینک');
  }
  const description = metadata('description');
  expect(description).toHaveLength(1);
  expect(description[0]).toMatch(/محلی|بدون (درخواست|اتصال)/);
  const canonicals = elements.filter(
    (t) => t.tagName === 'link' && attribute(t, 'rel') === 'canonical',
  );
  expect(canonicals).toHaveLength(1);
  const canonical = canonicals[0];
  expect(canonical && new URL(attribute(canonical, 'href') ?? '').pathname).toBe(route);
});
