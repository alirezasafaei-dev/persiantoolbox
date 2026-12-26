import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import type { ResumeDraft } from '@/lib/career-documents/types';
import { awaitExportWindow } from './support/local-credit-account';

const database = process.env['PT_CREDIT_TEST_DATABASE_URL'];
test.skip(!database, 'Requires the isolated credit fixture and a local application server.');
test.use({ serviceWorkers: 'block', trace: 'off', video: 'off', screenshot: 'off' });

test('real account, paid PDF, Word retry and balance share one database ledger', async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(150_000);
  const target = new URL(database ?? '');
  if (
    baseURL !== 'http://localhost:3100' ||
    target.protocol !== 'postgresql:' ||
    target.host !== '127.0.0.1:54341' ||
    target.pathname !== '/pt_credit_fixture' ||
    process.env['DATABASE_URL'] !== database
  ) {
    throw new Error('Expected only the local credit fixture');
  }
  const client = new Client({ connectionString: database });
  const id = randomUUID();
  const session = randomBytes(32).toString('hex');
  const now = Date.now();
  const email = `${id}@example.invalid`;
  await client.connect();
  try {
    await awaitExportWindow(client, 4);
    await client.query(
      'INSERT INTO users (id,email,password_hash,created_at) VALUES ($1,$2,$3,$4)',
      [id, email, 'fixture', now],
    );
    await client.query(
      "INSERT INTO subscriptions (id,user_id,plan_id,status,started_at,expires_at) VALUES ($1,$2,'pack-3','active',$3,$4)",
      [randomUUID(), id, now - 1000, now + 86_400_000],
    );
    await client.query(
      'INSERT INTO sessions (id,token,user_id,created_at,expires_at) VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), session, id, now, now + 3600_000],
    );
    await page
      .context()
      .addCookies([{ name: 'pt_session', value: session, url: baseURL, httpOnly: true }]);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.name));
    const localPosts: string[] = [];
    await page.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== baseURL) {
        await route.abort();
        return;
      }
      if (request.method() === 'POST' && url.pathname === '/api/export/token') {
        localPosts.push(Object.keys(request.postDataJSON()).sort().join(','));
      }
      await route.continue();
    });

    await page.goto('/account');
    const consent = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
    await consent.click();
    await expect(consent).toBeHidden();
    const panel = page.getByRole('region', { name: 'اعتبار خروجی' });
    await expect(panel.getByText('۳ از ۳ اعتبار')).toBeVisible();
    const draft: ResumeDraft = {
      id: 'sample',
      documentType: 'resume-fa',
      templateId: 'resume-fa',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
      profile: {
        fullName: 'متقاضی نمونه',
        summary: 'گزارش آزمایشی',
        email: 'sample@example.invalid',
      },
      experiences: [
        {
          id: 'one',
          company: 'شرکت نمونه',
          position: 'Accountant',
          startDate: '2025-01-01',
          description: 'تنظیم گزارش مالی',
        },
      ],
      education: [],
      skills: [{ id: 'sample', name: 'Excel' }],
      languages: [],
      projects: [],
      certifications: [],
    };
    await page.evaluate(
      (value) => localStorage.setItem('persian-tools.career-drafts.v1', JSON.stringify([value])),
      draft,
    );
    for (const width of [320, 360, 390, 1440]) {
      for (const theme of ['light', 'dark'] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: theme });
        await page.evaluate((mode) => localStorage.setItem('theme', mode), theme);
        await page.reload();
        await expect(panel.getByText('۳ از ۳ اعتبار')).toBeVisible();
        await expect(panel.getByText('۰ از ۳ خروجی')).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
        await panel.screenshot({ path: testInfo.outputPath(`credits-${width}-${theme}.png`) });
      }
    }

    let confirmations = 0;
    const confirmationCount = () => confirmations;
    await page.route('**/api/export/token', async (route) => {
      if (
        route.request().method() === 'PATCH' &&
        route.request().postDataJSON().action === 'confirm'
      ) {
        confirmations++;
        if (confirmations === 1) {
          const first = await route.fetch();
          expect(first.ok()).toBe(true);
          await route.abort('failed');
          return;
        }
      }
      await route.fallback();
    });
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const verified = page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/subscription/status',
      );
      await page.goto('/career-tools/resume-builder?type=persian-resume');
      expect((await verified).ok()).toBe(true);
      await expect(page.locator('#profile-fullName')).toHaveValue(draft.profile.fullName);
      for (let step = 0; step < 9; step++) {
        await page.getByRole('button', { name: 'مرحله بعد' }).click();
      }
      await page.getByRole('button', { name: 'تأیید و دانلود' }).click();
      await page.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }).check();
      for (const [label, suffix] of [
        ['PDF', 'pdf'],
        ['Word', 'docx'],
      ] as const) {
        const [download, permit] = await Promise.all([
          page.waitForEvent('download'),
          page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname === '/api/export/token' && r.request().method() === 'POST',
          ),
          page.getByRole('button', { name: `دانلود ${label}`, exact: true }).click(),
        ]);
        const result = await permit.json();
        expect(result.ok).toBe(true);
        expect(Boolean(result.retry)).toBe(width !== 1440 || label !== 'PDF');
        expect(result.creditsRemaining).toBe(2);
        const path = testInfo.outputPath(`resume-${width}.${suffix}`);
        await download.saveAs(path);
        expect(await download.failure()).toBeNull();
        const bytes = readFileSync(path);
        if (suffix === 'pdf') {
          expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
        } else {
          const xml = await (await JSZip.loadAsync(bytes))
            .file('word/document.xml')
            ?.async('string');
          expect(xml).toContain('Accountant');
          expect(xml).toContain('متقاضی نمونه');
        }
        await expect.poll(confirmationCount).toBe(2);
      }
    }
    const rows = await client.query(
      'SELECT product,credit_cost,status FROM export_transactions WHERE user_id=$1',
      [id],
    );
    expect(rows.rows).toEqual([{ product: 'career', credit_cost: 1, status: 'confirmed' }]);
    expect(localPosts).toEqual(['product', 'product', 'product', 'product']);
    await page.goto('/account');
    await expect(panel.getByText('۲ از ۳ اعتبار')).toBeVisible();
    await expect(panel.getByText('۱ از ۳ خروجی')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await page.context().clearCookies();
    await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    await client.query('DELETE FROM export_transactions WHERE user_id=$1', [id]);
    await client.query('DELETE FROM export_credits WHERE user_id=$1', [id]);
    await client.query('DELETE FROM subscriptions WHERE user_id=$1', [id]);
    await client.query('DELETE FROM users WHERE id=$1', [id]);
    await client.end();
  }
});
