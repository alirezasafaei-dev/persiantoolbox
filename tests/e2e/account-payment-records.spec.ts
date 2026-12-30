import { test, expect } from '@playwright/test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { PDFDocument } from 'pdf-lib';

const database = process.env['PT347_TEST_DATABASE_URL'];
test.use({ serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' });

test('real account receipts: retry, page history, isolation and PDF download without gateway', async ({
  page,
  baseURL,
}, info) => {
  test.skip(!database, 'Requires the isolated payment fixture');
  test.setTimeout(120000);
  const target = new URL(database!);
  if (
    baseURL !== 'http://localhost:3100' ||
    target.protocol !== 'postgresql:' ||
    target.host !== '127.0.0.1:54339' ||
    target.pathname !== '/pt347_fixture' ||
    target.search ||
    target.hash ||
    process.env['DATABASE_URL'] !== database
  ) {
    throw new Error('Only local synthetic payment fixture permitted');
  }
  const client = new Client({ connectionString: database });
  const uid = randomUUID();
  const foreign = randomUUID();
  const session = randomBytes(32).toString('hex');
  const delivered = randomUUID();
  const undelivered = randomUUID();
  const older = randomUUID();
  const foreignPayment = randomUUID();
  const now = Date.now();
  await client.connect();
  try {
    for (const id of [uid, foreign]) {
      await client.query(
        'INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)',
        [id, `${id}@example.invalid`, 'fixture', now],
      );
    }
    await client.query(
      'INSERT INTO sessions (id,token,user_id,created_at,expires_at) VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), session, uid, now, now + 3600000],
    );
    const insert = async (
      id: string,
      owner: string,
      status: string,
      timestamp: number,
      currency = 'TOMAN',
    ) => {
      await client.query(
        'INSERT INTO payments (id,user_id,amount,currency,method,status,metadata,created_at,completed_at) VALUES ($1,$2,49000,$3,$4,$5,$6,$7,$8)',
        [
          id,
          owner,
          currency,
          'zarinpal',
          status,
          JSON.stringify({ planId: 'pack-3' }),
          timestamp,
          status === 'completed' ? timestamp + 100 : null,
        ],
      );
    };
    await insert(delivered, uid, 'completed', now - 2000);
    await insert(undelivered, uid, 'completed', now - 3000);
    await insert(foreignPayment, foreign, 'completed', now - 1000);
    for (let n = 0; n < 9; n++) await insert(randomUUID(), uid, 'completed', now - 5000 - n * 1000);
    await insert(older, uid, 'completed', now - 20000, 'UNKNOWN');
    await client.query(
      "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at,payment_id) VALUES ($1,$2,'pack-3','active',$3,$4,$5)",
      [randomUUID(), uid, now - 1000, now + 86400000, delivered],
    );
    await page
      .context()
      .addCookies([{ name: 'pt_session', value: session, url: baseURL, httpOnly: true }]);
    const mutations: string[] = [];
    let injectFailure = true;
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== baseURL) return route.abort();
      if (url.pathname.startsWith('/api/subscription/') && route.request().method() !== 'GET')
        mutations.push(url.pathname);
      if (url.pathname === '/api/payments/history' && injectFailure) {
        injectFailure = false;
        return route.fulfill({ status: 503, json: { ok: false } });
      }
      return route.continue();
    });
    await page.goto('/account');
    const cookie = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
    await expect(cookie).toBeVisible();
    await cookie.click();
    await expect(cookie).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'تلاش دوباره برای دریافت پرداخت‌ها' }),
    ).toBeVisible();
    await expect(page.getByText('هنوز پرداختی ثبت نشده است.')).toHaveCount(0);
    await page.getByRole('button', { name: 'تلاش دوباره برای دریافت پرداخت‌ها' }).click();
    const confirmed = page
      .locator('li')
      .filter({ has: page.getByText(delivered, { exact: true }) });
    const pending = page
      .locator('li')
      .filter({ has: page.getByText(undelivered, { exact: true }) });
    await expect(confirmed.getByText('تحویل ثبت شده است.')).toBeVisible();
    await expect(pending.getByText('تحویل خرید هنوز تأیید نشده است.')).toBeVisible();
    await expect(page.getByText(foreignPayment, { exact: true })).toHaveCount(0);
    for (const width of [320, 360, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme });
        await page.evaluate((mode) => {
          document.documentElement.setAttribute('data-theme', mode);
          document.documentElement.classList.toggle('dark', mode === 'dark');
        }, theme);
        await expect(confirmed.getByRole('button', { name: 'دانلود رسید PDF' })).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
      }
      if (width !== 320 && width !== 1440) continue;
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        confirmed.getByRole('button', { name: 'دانلود رسید PDF' }).click(),
      ]);
      const output = info.outputPath(`receipt-${width}.pdf`);
      await download.saveAs(output);
      const bytes = readFileSync(output);
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const pdf = await getDocument({ data: Uint8Array.from(bytes), useSystemFonts: false })
        .promise;
      try {
        const items = (await (await pdf.getPage(1)).getTextContent()).items;
        const content = items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
        const text = content
          .replace(/[۰-۹٠-٩]/gu, (digit) => String(digit.codePointAt(0)! % 16))
          .replace(/\s/gu, '');
        expect(text).toContain(delivered);
        expect(text).toContain('49٬000');
        expect(content.replace(/\s/gu, '')).toContain('تحویلثبتشدهاست.');
      } finally {
        await pdf.destroy();
      }
    }
    await page.getByRole('button', { name: 'پرداخت‌های قدیمی‌تر' }).click();
    const old = page.locator('li').filter({ has: page.getByText(older, { exact: true }) });
    await expect(old.getByText('واحد مبلغ نیازمند بررسی است.')).toBeVisible();
    await expect(old.getByRole('button', { name: 'دانلود رسید PDF' })).toHaveCount(0);
    await page.getByRole('button', { name: 'پرداخت‌های جدیدتر' }).click();
    await expect(confirmed).toBeVisible();
    await page.goto('/premium');
    const main = page.locator('main');
    await expect(main).not.toContainText(/لغو در هر زمان|ضمانت بازگشت وجه|پشتیبانی ۲۴\/۷/);
    await expect(main).toContainText('درخواست بازگشت وجه');
    await expect(main.getByRole('link', { name: 'پشتیبانی', exact: true })).toHaveAttribute(
      'href',
      '/support',
    );
    await main.getByRole('link', { name: 'تاریخچهٔ پرداخت‌ها' }).click();
    await expect(page).toHaveURL(/\/account#payment-history$/);
    await expect(confirmed).toBeVisible();
    await expect(page.locator('#payment-history h3')).toBeInViewport();
    // A choice can disappear in another tab after the full ledger has loaded.
    // Reopening the consent banner must not scroll to the bottom of the region.
    const other = await page.context().newPage();
    try {
      await other.goto('/robots.txt');
      await other.evaluate(() => localStorage.removeItem('pt-consent'));
    } finally {
      await other.close();
    }
    await expect(page.getByRole('dialog', { name: 'cookie consent' })).toBeVisible();
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await expect(page.locator('#payment-history')).toBeFocused();
    await expect(page.locator('#payment-history h3')).toBeInViewport({ ratio: 1 });
    expect(
      await page.locator('#payment-history h3').evaluate((heading) => {
        const box = heading.getBoundingClientRect();
        return heading.contains(
          document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
        );
      }),
    ).toBe(true);
    await expect(page.getByText(foreignPayment, { exact: true })).toHaveCount(0);
    expect(mutations).toEqual([]);
    const counts = await client.query('SELECT COUNT(*)::int AS n FROM payments WHERE user_id=$1', [
      uid,
    ]);
    expect(counts.rows[0].n).toBe(12);
  } finally {
    await page.context().clearCookies();
    await client.query('DELETE FROM users WHERE id IN ($1,$2)', [uid, foreign]);
    await client.end();
  }
});
