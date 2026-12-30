import { test, expect } from '@playwright/test';
import {
  expectCounterToIncrease,
  isRetryBackendEnabled,
  retryTimeouts,
  routeJsonByPath,
} from './helpers/retry';

test.use({ serviceWorkers: 'block' });

test.describe('Retry scenarios for account/history flows', () => {
  test.skip(
    !isRetryBackendEnabled,
    'Enable with E2E_RETRY_BACKEND=1 in deterministic backend fixtures.',
  );

  test.beforeEach(async ({ page, baseURL }) => {
    const local = new URL(baseURL ?? '');
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
    await page.context().route('**/*', (route) => {
      const request = route.request();
      if (
        new URL(request.url()).origin !== local.origin ||
        !['GET', 'HEAD'].includes(request.method())
      )
        return route.abort();
      return route.continue();
    });
    await routeJsonByPath(page, '/api/payments/history', async (route) => {
      await route.fulfill({ json: { ok: true, payments: [], page: 1, hasMore: false } });
    });
  });

  // More than one component can mount before the user retries. Keep every
  // initial read failing so a second mount cannot recover in place of a click.
  test('account page retries after transient auth/me failure', async ({ page }) => {
    let authMeCount = 0;
    let canRecover = false;

    await routeJsonByPath(page, '/api/auth/me', async (route) => {
      authMeCount += 1;
      if (!canRecover) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'SERVER_ERROR' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: { id: 'u-1', email: 'user@example.com', createdAt: Date.now() - 1000 },
          subscriptionState: 'verified',
          awaitingFulfillment: false,
          subscription: {
            id: 'sub-1',
            planId: 'basic-monthly',
            status: 'active',
            startedAt: Date.now() - 86_400_000,
            expiresAt: Date.now() + 86_400_000,
          },
        }),
      });
    });

    await routeJsonByPath(page, '/api/history', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.abort();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ entries: [] }),
      });
    });

    await page.goto('/account');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
    await expectCounterToIncrease(() => authMeCount, retryTimeouts.firstFailureMs);
    await expect(page.getByText('بارگذاری اطلاعات حساب با خطا مواجه شد.')).toBeVisible({
      timeout: retryTimeouts.firstFailureMs,
    });
    const failures = authMeCount;
    canRecover = true;
    await page.getByRole('button', { name: 'تلاش مجدد' }).click();
    await expect(page.getByText('ارتباط مجدد برقرار شد و اطلاعات حساب بازیابی شد.')).toBeVisible({
      timeout: retryTimeouts.recoveryMs,
    });
    await expect(page.getByRole('heading', { name: 'حساب کاربری' })).toBeVisible({
      timeout: retryTimeouts.recoveryMs,
    });
    await expect(page.getByText('user@example.com')).toBeVisible();
    expect(authMeCount).toBeGreaterThan(failures);
    await expect(page.getByText('بارگذاری اطلاعات حساب با خطا مواجه شد.')).toHaveCount(0);
  });

  test('account history retries after transient API failure', async ({ page }) => {
    let authMeCount = 0;
    let canRecover = false;
    let historyGetCount = 0;

    await routeJsonByPath(page, '/api/auth/me', async (route) => {
      authMeCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: { id: 'u-1', email: 'user@example.com', createdAt: Date.now() - 1000 },
          subscriptionState: 'verified',
          awaitingFulfillment: false,
          subscription: {
            id: 'sub-1',
            planId: 'basic-monthly',
            status: 'active',
            startedAt: Date.now() - 86_400_000,
            expiresAt: Date.now() + 86_400_000,
          },
        }),
      });
    });

    await routeJsonByPath(page, '/api/history', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.abort();
        return;
      }
      historyGetCount += 1;
      if (!canRecover) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'SERVER_ERROR' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entries: [
            {
              id: 'h-1',
              tool: 'loan-calculator',
              inputSummary: 'مبلغ: ۱۰۰۰۰۰۰۰',
              outputSummary: 'قسط: ۲۵۰۰۰۰۰',
              createdAt: Date.now(),
            },
            {
              id: 'h-2',
              tool: 'date-tools',
              inputSummary: '1403/01/01',
              outputSummary: '2024/03/20',
              createdAt: Date.now(),
            },
          ],
        }),
      });
    });

    await page.goto('/account');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
    await expectCounterToIncrease(() => authMeCount, retryTimeouts.firstFailureMs);
    await expectCounterToIncrease(() => historyGetCount, retryTimeouts.firstFailureMs);
    await expect(page.getByText('دریافت تاریخچه با خطا مواجه شد.')).toBeVisible({
      timeout: retryTimeouts.firstFailureMs,
    });
    const failures = historyGetCount;
    canRecover = true;
    await page.getByRole('button', { name: 'تلاش مجدد' }).click();
    await expect(page.getByText('ارتباط مجدد برقرار شد و تاریخچه بازیابی شد.')).toBeVisible({
      timeout: retryTimeouts.recoveryMs,
    });
    expect(historyGetCount).toBeGreaterThan(failures);
    await expect(page.getByText('دریافت تاریخچه با خطا مواجه شد.')).toHaveCount(0);
    await expect(page.getByText('loan-calculator')).toBeVisible();
    await expect(page.getByText('date-tools')).toBeVisible();
    await expect(page.getByText('1403/01/01 → 2024/03/20', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'خط زمانی فعالیت' })).toBeVisible();
  });

  test('date landing stays private and recent history on image-tools retries after transient API failure', async ({
    page,
    context,
    baseURL,
  }) => {
    let canRecover = false;
    await context.addCookies([
      {
        name: 'pt_session',
        value: 'mock-session',
        url: new URL(baseURL ?? '').origin,
      },
    ]);

    let historyGetCount = 0;
    await routeJsonByPath(page, '/api/history', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.abort();
        return;
      }
      historyGetCount += 1;
      if (!canRecover) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'SERVER_ERROR' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entries: [
            {
              id: 'h-2',
              tool: 'date-tools',
              inputSummary: '1403/01/01',
              outputSummary: '2024/03/20',
              createdAt: Date.now(),
            },
            {
              id: 'h-3',
              tool: 'image-compress',
              inputSummary: 'ورودی آزمایشی',
              outputSummary: 'خروجی آزمایشی',
              createdAt: Date.now(),
            },
          ],
        }),
      });
    });

    await page.goto('/date-tools');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها' }).click();
    await expect(
      page
        .locator('main a[href="/date-tools/persian-calendar"]')
        .filter({ hasText: 'تقویم فارسی' }),
    ).toBeVisible();
    expect(historyGetCount).toBe(0);
    await page.goto('/image-tools');
    await expect(page.getByText('آخرین عملیات تصویر', { exact: true })).toBeVisible();
    await expectCounterToIncrease(() => historyGetCount, retryTimeouts.firstFailureMs);
    await expect(page.getByText('دریافت تاریخچه با خطا مواجه شد.')).toBeVisible({
      timeout: retryTimeouts.firstFailureMs,
    });
    const failures = historyGetCount;
    canRecover = true;
    await page.getByRole('button', { name: 'تلاش مجدد' }).click();
    await expect(page.getByText('اتصال دوباره برقرار شد و تاریخچه بازیابی شد.')).toBeVisible({
      timeout: retryTimeouts.recoveryMs,
    });
    expect(historyGetCount).toBeGreaterThan(failures);
    await expect(page.getByText('دریافت تاریخچه با خطا مواجه شد.')).toHaveCount(0);
    await expect(page.getByText('image-compress')).toBeVisible();
    await expect(page.getByText('ورودی آزمایشی')).toBeVisible();
    await expect(page.getByText('خروجی آزمایشی')).toBeVisible();
    await expect(page.getByText('date-tools')).toHaveCount(0);
    await expect(page.getByText('1403/01/01')).toHaveCount(0);
    await expect(page.getByText('2024/03/20')).toHaveCount(0);
  });
});
