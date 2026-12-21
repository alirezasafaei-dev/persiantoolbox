import { expect, test } from '@playwright/test';
import { SaxesParser } from 'saxes';

const html = [
  '<link rel="canonical" href="https://paste.example.invalid/item">',
  '<meta name="robots" content="noindex">',
  '<meta property="og:title" content="ابزارها">',
  '<h1>بررسی <strong>محلی</strong></h1>',
  '<a href="/blog">بلاگ</a>',
  '<img src="https://paste.example.invalid/offline.png">',
].join('');
const sitemap = '<urlset><url><loc>https://paste.example.invalid/item</loc></url></urlset>';
const cases = [
  ['heading-structure-checker', 'تحلیل ساختار', 'بررسی محلی', html],
  ['canonical-checker', 'بررسی', 'تعداد canonical: 1', html],
  ['open-graph-checker', 'بررسی تگ‌ها', 'og:title: ✓', html],
  ['indexability-checker', 'بررسی', 'غیرقابل ایندکس', html],
  ['broken-link-checker', 'استخراج و دسته‌بندی', 'تعداد کل لینک: 1', html],
  ['sitemap-checker', 'تحلیل', 'تعداد URL: 1', sitemap],
] as const;

for (const width of [390, 1440]) {
  for (const [routeName, button, output, input] of cases) {
    test(`pasted content stays offline in ${routeName} at ${width}px`, async ({
      page,
      baseURL,
    }) => {
      const url = new URL(`/seo-tools/${routeName}`, baseURL);
      await page.setViewportSize({ width, height: 900 });
      const requested: string[] = [];
      await page.route('**/*', (route) => {
        const target = new URL(route.request().url());
        if (target.hostname === 'paste.example.invalid') requested.push(target.pathname);
        return target.origin === url.origin ? route.continue() : route.abort();
      });
      await page.goto(url.href);
      await page.locator('textarea').first().fill(input);
      await page.getByRole('button', { name: button, exact: true }).first().click();
      await expect(page.getByText(output).first()).toBeVisible();
      expect(requested).toEqual([]);
    });
  }
}

test('the RSS feed contains readable absolute links to published articles', async ({ request }) => {
  const response = await request.get('/feed.xml');
  expect(response.status()).toBe(200);
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  const parser = new SaxesParser();
  let link = '';
  let inLink = false;
  const links: string[] = [];
  parser.on('opentag', ({ name }) => {
    inLink = name === 'link';
    link = '';
  });
  parser.on('text', (text) => {
    if (inLink) link += text;
  });
  parser.on('closetag', ({ name }) => {
    if (name === 'link') links.push(link);
    inLink = false;
  });
  parser.write(await response.text()).close();
  expect(links.length).toBeGreaterThan(1);
  expect(
    links.slice(1).every((item) => /^https:\/\/persiantoolbox\.ir\/blog\/[\w-]+$/.test(item)),
  ).toBe(true);
});
