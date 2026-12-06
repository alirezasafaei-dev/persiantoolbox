import { expect, test } from '@playwright/test';

test('keeps optional requests off until consent and saves a withdrawal on reload', async ({
  page,
}) => {
  const optionalRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      /\/api\/(ads|analytics)(?:\/|$)/.test(url.pathname) ||
      /googletagmanager\.com|google-analytics\.com|plausible\.io/.test(url.hostname)
    ) {
      optionalRequests.push(url.pathname);
    }
  });

  await page.goto('/salary');
  await expect(page.getByTestId('salary-mode-switcher')).toHaveAttribute(
    'data-client-ready',
    'true',
    { timeout: 20_000 },
  );
  await expect(page.getByRole('dialog', { name: 'cookie consent' })).toHaveCount(0);
  await expect(page.getByText('نمایش تبلیغ غیرشخصی')).toHaveCount(0);
  expect(optionalRequests).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('pt-consent'))).toBeNull();

  await page.goto('/privacy');
  await page.getByRole('button', { name: 'فعال‌کردن آمار بازدید' }).click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('pt-consent') ?? '{}').analytics_storage,
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'خاموش‌کردن آمار بازدید' }).click();
  optionalRequests.length = 0;
  await page.reload();
  await expect(page.getByRole('button', { name: 'فعال‌کردن آمار بازدید' })).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('pt-consent') ?? '{}').analytics_storage,
    ),
  ).toBe(false);
  await page.goto('/salary');
  await expect(page.getByTestId('salary-mode-switcher')).toHaveAttribute(
    'data-client-ready',
    'true',
    { timeout: 20_000 },
  );
  expect(optionalRequests).toEqual([]);
});
