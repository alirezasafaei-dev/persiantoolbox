import { test, expect } from '@playwright/test';
import { randomUUID, randomBytes, randomInt, createHash } from 'node:crypto';
import { Client } from 'pg';
import { hashPassword } from '../../lib/server/passwords';

const database = process.env['PT_AUTH_TEST_DATABASE_URL'];
test.skip(!database, 'Requires the isolated account acceptance database.');
const fixturePassword = 'FixtureBrowser42!';
const newPassword = 'FixtureBrowserChanged42!';

async function connection() {
  if (!database) throw new Error('Missing fixture database');
  const target = new URL(database);
  if (
    !['localhost', '127.0.0.1'].includes(target.hostname) ||
    target.pathname !== '/pt_auth_synthetic'
  )
    throw new Error('Dedicated synthetic database required');
  const client = new Client({ connectionString: database });
  await client.connect();
  return client;
}

test.beforeAll(async () => {
  const client = await connection();
  try {
    await client.query("DELETE FROM rate_limits WHERE key LIKE 'auth:%'");
  } finally {
    await client.end();
  }
});

test('recovery and account UI at required viewports in both themes', async ({
  browser,
  baseURL,
}) => {
  for (const width of [320, 360, 390, 1440]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({
        baseURL: baseURL ?? 'http://localhost:3100',
        viewport: { width, height: 900 },
        colorScheme,
      });
      await context.addInitScript((theme) => localStorage.setItem('theme', theme), colorScheme);
      const page = await context.newPage();
      const email = `${randomUUID()}@example.invalid`;
      await page.goto('/account');
      await expect(page.getByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
      await page.getByRole('link', { name: 'رمز عبور را فراموش کرده‌اید؟' }).click();
      await expect(page.getByRole('heading', { name: 'بازیابی رمز عبور' })).toBeVisible();
      await page.getByLabel('ایمیل حساب').fill(email);
      const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/forgot-password'));
      await page.getByRole('button', { name: 'درخواست لینک بازیابی' }).click();
      expect((await response).status()).toBe(202);
      await expect(page.getByText('درخواست ثبت شد.', { exact: false })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.goto('/reset-password');
      await expect(page.getByText('لینک بازیابی نامعتبر است.', { exact: false })).toBeVisible();
      await context.close();
    }
  }
});

test('sets a new password with a synthetic challenge, rejects replay and old sessions', async ({
  page,
}) => {
  const purchasePath = '/account?from=pricing&billing=yearly&planId=pro';
  const client = await connection();
  const id = randomUUID();
  const email = `${randomUUID()}@example.invalid`;
  const token = randomBytes(32).toString('hex');
  try {
    await client.query(
      "INSERT INTO users (id,email,password_hash,created_at,role) VALUES ($1,$2,$3,$4,'user')",
      [id, email, await hashPassword(fixturePassword), Date.now()],
    );
    await client.query(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2,$3)',
      [id, createHash('sha256').update(token).digest('hex'), Date.now() + 60000],
    );
    await page.goto(purchasePath);
    await page.getByRole('link', { name: /فراموش/ }).click();
    await page.getByLabel('ایمیل حساب').fill(email);
    const requested = page.waitForResponse((r) => r.url().endsWith('/api/auth/forgot-password'));
    await page.getByRole('button', { name: 'درخواست لینک بازیابی' }).click();
    expect((await requested).status()).toBe(202);
    await expect(page.getByText('درخواست ثبت شد.', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'بازگشت به ورود' }).click();
    await expect(page).toHaveURL(purchasePath);
    await page.getByLabel('ایمیل', { exact: true }).fill(email);
    await page.getByLabel('رمز عبور', { exact: true }).fill(newPassword);
    const invalid = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
    await page.locator('form').getByRole('button', { name: 'ورود', exact: true }).click();
    expect((await invalid).status()).toBe(401);
    await expect(
      page.getByRole('alert').filter({ hasText: /اشتباه|نادرست|صحیح نیست/ }),
    ).toBeVisible();
    await expect(page).toHaveURL(purchasePath);
    await page.getByLabel('رمز عبور', { exact: true }).fill(fixturePassword);
    const loginReply = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
    await page.locator('form').getByRole('button', { name: 'ورود', exact: true }).click();
    expect((await loginReply).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'نشست‌های فعال' })).toBeVisible();
    await expect(page.locator('#plan-select')).toHaveValue('pro');
    await expect(page.getByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toHaveAttribute(
      'href',
      '/pricing?billing=yearly&planId=pro',
    );
    const old = await page.context().cookies();
    await page.goto(`/reset-password#token=${token}`);
    await page.getByLabel('رمز عبور جدید', { exact: true }).fill(newPassword);
    await page.getByLabel('تکرار رمز عبور', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'تعیین رمز عبور' }).click();
    await expect(page.getByText('لطفاً دوباره وارد شوید.', { exact: false })).toBeVisible();
    expect(page.url()).not.toContain(token);
    await expect(page.getByRole('link', { name: 'بازگشت به ورود' })).toHaveAttribute(
      'href',
      purchasePath,
    );
    const me = await page.request.get('/api/auth/me');
    expect(me.status()).toBe(401);
    expect(old.some((cookie) => cookie.name === 'pt_session')).toBe(true);
    const replay = await page.request.post('/api/auth/reset-password', {
      headers: { origin: new URL(page.url()).origin },
      data: { token, password: newPassword },
    });
    expect(replay.status()).toBe(400);
    // A mail client can reopen a link in the same tab without reloading the document.
    await page.goto(`/reset-password#token=${token}`);
    await expect(page.getByLabel('رمز عبور جدید', { exact: true })).toHaveValue('');
    await expect(page.getByText('لطفاً دوباره وارد شوید.', { exact: false })).toHaveCount(0);
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel('رمز عبور جدید', { exact: true }).fill(newPassword);
    await page.getByLabel('تکرار رمز عبور', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'تعیین رمز عبور' }).click();
    await expect(page.getByText('لینک بازیابی نامعتبر یا منقضی شده است.')).toBeVisible();
    await page.goto(purchasePath);
    await page.getByLabel('ایمیل', { exact: true }).fill(email);
    await page.getByLabel('رمز عبور', { exact: true }).fill(newPassword);
    const newLoginReply = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
    await page.locator('form').getByRole('button', { name: 'ورود', exact: true }).click();
    expect((await newLoginReply).status()).toBe(200);
    await expect(page.locator('#plan-select')).toHaveValue('pro');
    await expect(page.getByRole('heading', { name: 'نشست‌های فعال' })).toBeVisible();
  } finally {
    await client.query('DELETE FROM users WHERE id = $1', [id]);
    await client.end();
  }
});
test('confirms signup, email change and a linked phone in the browser with synthetic delivery', async ({
  page,
}) => {
  const client = await connection();
  const address = `${randomUUID()}@example.invalid`;
  const replacement = `${randomUUID()}@example.invalid`;
  const phone = `+98900${String(randomInt(0, 10000000)).padStart(7, '0')}`;
  let userId: string | undefined;
  async function confirmEmail(destination: string) {
    const queued = await client.query<{
      purpose: string;
      user_id: string | null;
      password_hash: string;
    }>(
      'SELECT purpose, user_id, password_hash FROM identity_email_requests WHERE email = $1 ORDER BY created_at DESC LIMIT 1',
      [destination],
    );
    const job = queued.rows[0];
    if (!job) throw new Error('Verification request missing');
    const token = randomBytes(32).toString('hex');
    await client.query(
      'INSERT INTO identity_email_challenges (token_hash, purpose, email, user_id, password_hash, expires_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [
        createHash('sha256').update(token).digest('hex'),
        job.purpose,
        destination,
        job.user_id,
        job.password_hash,
        Date.now() + 60000,
      ],
    );
    await client.query('DELETE FROM identity_email_requests WHERE email = $1', [destination]);
    await page.goto(`/verify-email#token=${token}`);
    await page.getByLabel('رمز عبور حساب').fill(fixturePassword);
    const confirmation = page.waitForResponse((r) => r.url().endsWith('/api/auth/verify-email'));
    await page.getByRole('button', { name: 'تأیید ایمیل', exact: true }).click();
    expect((await confirmation).status()).toBe(200);
    await expect(page.getByText('ایمیل تأیید شد.', { exact: false })).toBeVisible();
  }
  async function login(destination: string) {
    if (destination === address) {
      const back = page.getByRole('link', { name: 'بازگشت به ورود' });
      await expect(back).toHaveAttribute(
        'href',
        '/account?from=pricing&billing=monthly&planId=standard',
      );
      await back.click();
    } else {
      await page.goto('/account');
    }
    await page.getByLabel('ایمیل', { exact: true }).fill(destination);
    await page.getByLabel('رمز عبور', { exact: true }).fill(fixturePassword);
    const loginReply = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
    await page.locator('form').getByRole('button', { name: 'ورود', exact: true }).click();
    expect((await loginReply).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'نشست‌های فعال' })).toBeVisible();
  }
  try {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/account?from=pricing&billing=monthly&planId=standard');
    await page.getByRole('button', { name: 'ثبت‌نام', exact: true }).click();
    await page.getByLabel('ایمیل', { exact: true }).fill(address);
    await page.getByLabel('رمز عبور', { exact: true }).fill(fixturePassword);
    await page.getByLabel('تکرار رمز عبور', { exact: true }).fill(fixturePassword);
    const enrollment = page.waitForResponse((r) => r.url().endsWith('/api/auth/register'));
    await page.locator('form').getByRole('button', { name: 'ثبت‌نام', exact: true }).click();
    expect((await enrollment).status()).toBe(202);
    await expect(page.getByText('درخواست ثبت شد.', { exact: false })).toBeVisible();
    expect((await client.query('SELECT id FROM users WHERE email = $1', [address])).rowCount).toBe(
      0,
    );
    await confirmEmail(address);
    const account = await client.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE email = $1',
      [address],
    );
    userId = account.rows[0]?.id;
    expect(userId).toBeTruthy();
    await login(address);
    await expect(page.locator('#plan-select')).toHaveValue('standard');
    await expect(page.getByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toHaveAttribute(
      'href',
      '/pricing?billing=monthly&planId=standard',
    );
    const identity = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'تأیید یا تغییر ایمیل' }) })
      .last();
    await identity.getByLabel('ایمیل', { exact: true }).fill(replacement);
    await identity.getByLabel('رمز عبور فعلی').fill(fixturePassword);
    const change = page.waitForResponse((r) => r.url().endsWith('/api/auth/update-profile'));
    await identity.getByRole('button', { name: 'درخواست تأیید ایمیل' }).click();
    expect((await change).status()).toBe(202);
    await confirmEmail(replacement);
    const same = await client.query('SELECT id FROM users WHERE email = $1', [replacement]);
    expect(same.rows[0]?.['id']).toBe(userId);
    await login(replacement);
    const attach = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'اتصال یا تغییر شماره موبایل' }) })
      .last();
    await attach.getByLabel('شماره موبایل').fill(phone);
    await attach.getByLabel('رمز عبور فعلی').fill(fixturePassword);
    const attachRequest = page.waitForResponse((r) => r.url().endsWith('/api/auth/phone/request'));
    await attach.getByRole('button', { name: 'درخواست کد' }).click();
    const attachResponse = await attachRequest;
    expect(attachResponse.status()).toBe(202);
    const attachId = (await attachResponse.json()).challengeId;
    await client.query('UPDATE phone_challenges SET code_hash = $1 WHERE id = $2', [
      await hashPassword('123456'),
      attachId,
    ]);
    await attach.getByLabel('کد شش رقمی').fill('۱۲۳۴۵۶');
    const attachProof = page.waitForResponse((r) => r.url().endsWith('/api/auth/phone/verify'));
    await attach.getByRole('button', { name: 'تأیید کد' }).click();
    expect((await attachProof).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
    // Simulate arrival of the login SMS after the cooldown. The queue is still tested by the actual API request.
    await client.query("DELETE FROM rate_limits WHERE key LIKE 'auth:phone:cooldown:%'");
    const phoneLogin = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'ورود پیامکی' }) })
      .last();
    await phoneLogin.getByLabel('شماره موبایل').fill(phone);
    const loginRequest = page.waitForResponse((r) => r.url().endsWith('/api/auth/phone/request'));
    await phoneLogin.getByRole('button', { name: 'درخواست کد' }).click();
    const loginResponse = await loginRequest;
    expect(loginResponse.status()).toBe(202);
    const loginId = (await loginResponse.json()).challengeId;
    await client.query(
      'UPDATE phone_challenges SET code_hash = $1, user_id = $2, password_hash = $3 WHERE id = $4',
      [await hashPassword('654321'), userId, account.rows[0]?.password_hash, loginId],
    );
    await phoneLogin.getByLabel('کد شش رقمی').fill('654321');
    const loginProof = page.waitForResponse((r) => r.url().endsWith('/api/auth/phone/verify'));
    await phoneLogin.getByRole('button', { name: 'تأیید کد' }).click();
    expect((await loginProof).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'نشست‌های فعال' })).toBeVisible();
  } finally {
    if (userId) await client.query('DELETE FROM users WHERE id = $1', [userId]);
    await client.query('DELETE FROM identity_email_requests WHERE email = ANY($1)', [
      [address, replacement],
    ]);
    await client.end();
  }
});
