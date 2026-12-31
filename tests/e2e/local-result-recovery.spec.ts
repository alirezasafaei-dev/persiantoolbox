import { expect, test } from '@playwright/test';

test('password length agrees with the visible range after back and reload', async ({ page }) => {
  await page.goto('/validation-tools/persian-password');
  const dismiss = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await dismiss.isVisible()) {
    await dismiss.click();
  }
  await expect(page.getByRole('button', { name: 'حروف بزرگ' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const slider = page.getByRole('slider', { name: 'طول رمز عبور' });
  const size = page.getByText(/^طول رمز عبور:/);
  const check = async () => {
    await expect(page.locator('.select-all')).toHaveCount(0);
    await expect(size).toHaveText('طول رمز عبور: 16');
    await expect(slider).toHaveValue('16');
  };
  await expect(async () => {
    await slider.press('Home');
    await slider.press('End');
    await expect(size).toHaveText('طول رمز عبور: 64', { timeout: 800 });
  }).toPass({ timeout: 12000 });
  await expect(size).toHaveText('طول رمز عبور: 64');
  await page.goto('/robots.txt');
  await page.goBack();
  await check();
  await page.reload();
  await check();
});
