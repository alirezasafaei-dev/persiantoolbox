import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fillStandalone, samples } from './support/standalone-contracts';
import { BRAND } from '../../lib/brand';

const widths = [320, 360, 390, 1440];
const themes = ['light', 'dark'] as const;

async function screenAt(page: Page, width: number, theme: (typeof themes)[number]) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((mode) => {
    localStorage.setItem('theme', mode);
    document.documentElement.setAttribute('data-theme', mode);
    for (const name of ['light', 'dark']) {
      document.documentElement.classList.toggle(name, name === mode);
    }
  }, theme);
  await expect(page.locator('html')).toHaveClass(new RegExp(theme));
}

async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}

async function guestsOnly(page: Page, baseURL: string | undefined) {
  if (!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) {
    throw new Error('Use an isolated local server for checkout and form tests.');
  }
  const sent: string[] = [];
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) {
      return route.abort();
    }
    if (
      route.request().method() === 'POST' &&
      /^\/api\/(auth|subscription|export)\//.test(url.pathname)
    ) {
      sent.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  return sent;
}

const choices = [
  ['pack-3', 'monthly', 'بسته ۳ اعتباری'],
  ['basic', 'monthly', 'پایه'],
  ['standard', 'monthly', 'استاندارد'],
  ['pro', 'monthly', 'حرفه‌ای'],
  ['basic', 'yearly', 'پایه'],
  ['standard', 'yearly', 'استاندارد'],
  ['pro', 'yearly', 'حرفه‌ای'],
] as const;
for (const [index, [id, period, title]] of choices.entries()) {
  test(`restores guest selection through login, signup, reset and back - ${id} ${period}`, async ({
    page,
    baseURL,
  }, info) => {
    const sent = await guestsOnly(page, baseURL);
    await page.goto('/pricing');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    await screenAt(page, widths[index % widths.length] ?? 390, index % 2 ? 'dark' : 'light');
    const card = page
      .locator('.card')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    const yearly = page.getByRole('button', { name: /^سالانه/ });
    if (period === 'yearly') {
      await yearly.click();
      await expect(yearly).toHaveAttribute('aria-pressed', 'true');
    }
    const purchase =
      id === 'pack-3'
        ? page.getByRole('button', { name: 'خرید بسته ۳ اعتباری' })
        : card.getByRole('button', { name: 'خرید اشتراک' });
    await fits(page);
    await purchase.click();
    const params = `billing=${period}&planId=${id}`;
    const account = `/account?from=pricing&${params}`;
    await expect(page).toHaveURL(account);
    await expect(page.getByText(`انتخاب شما • ${title}`, { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'ثبت‌نام', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ایجاد حساب جدید' })).toBeVisible();
    await expect(page.getByText(`انتخاب شما • ${title}`, { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'ورود', exact: true }).click();
    const login = page.locator('form').getByRole('button', { name: 'ورود', exact: true });
    const email = page.getByLabel('ایمیل', { exact: true });
    await login.click();
    await expect(email).toBeFocused();
    await expect(page.getByText('ایمیل الزامی است', { exact: true })).toBeVisible();
    await expect(page.getByText('رمز عبور الزامی است', { exact: true })).toBeVisible();
    await email.fill('malformed');
    await expect(page.getByText('فرمت ایمیل صحیح نیست', { exact: true })).toBeVisible();
    await expect(page.getByText('ایمیل الزامی است', { exact: true })).toHaveCount(0);
    await fits(page);
    await page.screenshot({ path: info.outputPath('login-review.png') });
    await email.fill('buyer@example.invalid');
    await expect(page.getByText('فرمت ایمیل صحیح نیست', { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: /فراموش/ }).click();
    await expect(page).toHaveURL(`/forgot-password?from=pricing&${params}`);
    await page.reload();
    const back = page.getByRole('link', { name: 'بازگشت به ورود' });
    await expect(back).toHaveAttribute('href', account);
    await back.click();
    await expect(page).toHaveURL(account);
    await expect(page.getByText(`انتخاب شما • ${title}`, { exact: false })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`/forgot-password?from=pricing&${params}`);
    await page.goBack();
    await expect(page).toHaveURL(account);
    await page.goBack();
    await expect(page).toHaveURL(`/pricing?${params}`);
    await page.reload();
    await expect(yearly).toHaveAttribute('aria-pressed', String(period === 'yearly'));
    await expect(page.getByText('انتخاب شما', { exact: true })).toHaveCount(1);
    expect(sent).toEqual([]);
  });
}

async function fillInvoice(page: Page) {
  const next = () => page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
  await page.locator('#فروشنده-name').fill('فروشنده آزمایشی');
  await next();
  await page.locator('#خریدار-name').fill('خریدار آزمایشی');
  await next();
  await page.getByPlaceholder('شرح کالا/خدمت').first().fill('آزمون کالا');
  await page.getByLabel('قیمت واحد', { exact: true }).fill('125000');
  await next();
  await next();
  await page.getByRole('button', { name: 'تأیید و دانلود', exact: true }).click();
  await page.getByLabel('تأیید سلب مسئولیت').check();
}

async function checkDialog(page: Page, info: TestInfo, credit: string) {
  const trigger = page.getByRole('button', { name: /خروجی بدون واترمارک/ }).first();
  const dialog = page.getByRole('dialog', { name: 'خروجی حرفه‌ای' });
  const close = dialog.getByRole('button', { name: 'بستن', exact: true });
  for (const width of widths) {
    for (const theme of themes) {
      await screenAt(page, width, theme);
      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();
      await trigger.click();
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
      await expect(dialog).toContainText(`${credit} اعتبار نیاز دارد`);
      await expect(dialog).toContainText('۴۹٬۰۰۰ تومان');
      await expect(dialog).toContainText('۹۹٬۰۰۰ تومان');
      await expect(close).toBeFocused();
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      expect(
        await dialog.evaluate((el) => el.matches(':modal') && el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await page.keyboard.press('Shift+Tab');
      await expect(dialog.getByRole('button').last()).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      // A background control must not receive programmatic focus or clicks above the modal.
      await trigger.evaluate((el) => (el as HTMLElement).focus());
      await expect(close).toBeFocused();
      expect(
        await page.evaluate(() => document.elementFromPoint(4, innerHeight - 4)?.tagName),
      ).toBe('DIALOG');
      await fits(page);
      await page.screenshot({ path: info.outputPath(`purchase-${width}-${theme}.png`) });
      if (theme === 'dark') {
        await close.click();
      } else {
        await page.keyboard.press('Escape');
      }
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(page.getByLabel('تأیید سلب مسئولیت')).toBeChecked();
    }
  }
  // A pointer activation can arrive without a prior focus event on WebKit.
  await trigger.evaluate((element) => (element as HTMLElement).blur());
  await expect(trigger).not.toBeFocused();
  await trigger.click();
  await expect(close).toBeFocused();
  await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await dialog.getByRole('button', { name: /۴۹٬۰۰۰/ }).click();
  const continueLink = dialog.getByRole('link', { name: /برگهٔ جدید/ });
  await expect(continueLink).toHaveAttribute('target', '_blank');
  const [account] = await Promise.all([page.waitForEvent('popup'), continueLink.click()]);
  await expect(account).toHaveURL('/account?from=pricing&billing=monthly&planId=pack-3');
  await expect(account.getByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
  expect(await account.evaluate(() => window.opener === null)).toBe(true);
  await account.close();
  await page.bringToFront();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel('تأیید سلب مسئولیت')).toBeChecked();
}

for (const invoice of [true, false]) {
  test(`preserves ${
    invoice ? 'invoice' : 'lease'
  } and guards the purchase overlay at all widths`, async ({ page, baseURL }, info) => {
    test.setTimeout(120000);
    const sent = await guestsOnly(page, baseURL);
    await page.goto(
      invoice ? '/business-tools/document-studio?type=invoice' : '/contract-tools/lease-agreement',
    );
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    if (invoice) {
      await fillInvoice(page);
    } else {
      await fillStandalone(page, samples[0]);
    }
    await checkDialog(page, info, invoice ? '۱' : '۲');
    if (invoice) {
      await page.getByRole('button', { name: 'بازگشت', exact: true }).click();
      const preview = page.frameLocator('iframe[title="پیش‌نمایش سند"]').locator('body');
      await expect(preview).toContainText('۱۲۵,۰۰۰ تومان');
      await expect(preview).toContainText('آزمون کالا');
    } else {
      await page.getByRole('button', { name: 'پیش‌نمایش', exact: true }).click();
      await expect(page.frameLocator('iframe[title^="پیش‌نمایش"]').locator('body')).toContainText(
        samples[0][4],
      );
    }
    expect(sent).toEqual([]);
  });
}

test('activates complete local dial links without calling and separates support from the channel', async ({
  page,
  baseURL,
}, info) => {
  const sent = await guestsOnly(page, baseURL);
  await page.goto('/contact');
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  const phones = page.locator('a[href^="tel:"]');
  await expect(phones).toHaveCount(2);
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      (event) => {
        const a = event.target instanceof Element ? event.target.closest('a[href^="tel:"]') : null;
        if (a) {
          event.preventDefault();
          a.setAttribute('data-tested', String(event.isTrusted));
        }
      },
      true,
    );
  });
  for (const width of widths) {
    for (const theme of themes) {
      await screenAt(page, width, theme);
      for (const phone of await phones.all()) {
        await expect(phone).toHaveAttribute('href', 'tel:02191035398');
        await phone.evaluate((el) => el.removeAttribute('data-tested'));
        await phone.click();
        await expect(phone).toHaveAttribute('data-tested', 'true');
      }
      await fits(page);
      if (width === 320) {
        await page.screenshot({ path: info.outputPath(`contact-${theme}.png`) });
      }
    }
  }
  await expect(page.getByRole('link', { name: 'پشتیبانی تلگرام', exact: true })).toHaveAttribute(
    'href',
    BRAND.supportTelegramUrl,
  );
  await expect(page.locator('a[href^="mailto:"]').first()).toHaveAttribute(
    'href',
    /^mailto:.+@.+\..+$/,
  );
  await page.goto('/support');
  await expect(page.getByRole('link', { name: /پشتیبانی تلگرام/ })).toHaveAttribute(
    'href',
    BRAND.supportTelegramUrl,
  );
  await page.goto('/terms');
  await expect(page.locator('main')).toContainText('برای پیگیری پرداخت');
  await expect(page.locator('main a[href="/support"]').first()).toBeVisible();
  expect(sent).toEqual([]);
});
