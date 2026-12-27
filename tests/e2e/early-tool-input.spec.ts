import { expect, test } from '@playwright/test';

test.describe('Date difference without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('links the date tools category to a calculator for both calendars', async ({
    page,
    baseURL,
  }) => {
    const origin = new URL('/date-tools', baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const response = await page.goto('/date-tools', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    const card = page.getByRole('link', { name: 'شروع محاسبه اختلاف تاریخ', exact: true });
    await expect(card).toBeVisible();
    await expect(card).toContainText('محاسبه تعداد روزها بین دو تاریخ شمسی یا میلادی');
    await expect(card).toHaveAttribute('href', '/date-tools/date-difference');
    await card.click();
    await expect(page).toHaveURL(new URL('/date-tools/date-difference', origin).href);
  });

  test('shows the date-difference heading and method', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 840 });
    const path = '/date-tools/date-difference';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'محاسبه فاصله بین دو تاریخ شمسی و میلادی',
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText('معادل ماه و سال تقریبی است.', { exact: false }).first(),
    ).toBeVisible();
    await expect(page.getByText(/از ۱ تا ۱۱ فروردین، فاصلهٔ تقویمی ۱۰ روز است/)).toBeVisible();
    await expect(page.getByText(/در این مثال، حاصل ۱۱ روز است/)).toBeVisible();
    await expect(page.getByText(/برای محاسبه، جاوااسکریپت مرورگر را فعال کنید/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'روز شروع را هم حساب کنیم؟' })).toBeInViewport();
    await expect(page.getByLabel('سال تاریخ شروع', { exact: true })).toBeHidden();
    await expect(
      page.getByRole('link', { name: 'ابزارهای تاریخ', exact: true }).first(),
    ).toHaveAttribute('href', '/date-tools');
    await expect(page.getByText('با احتساب روز شروع و پایان', { exact: true })).toHaveCount(0);

    const guide = page.getByRole('link', { name: 'شمارش روزهای تقویمی و کاری', exact: true });
    await expect(guide).toHaveAttribute(
      'href',
      '/blog/calculate-date-difference-for-projects-and-hr',
    );
    await guide.click();
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'محاسبه فاصله بین دو تاریخ برای پروژه و منابع انسانی',
      }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'محاسبه اختلاف دو تاریخ', exact: true }).first().click();
    await expect(page).toHaveURL(/\/date-tools\/date-difference$/);
  });
});

for (const width of [320, 390, 1440]) {
  test(`keeps the first date field in the initial viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.clock.setFixedTime(new Date('2026-03-21T12:00:00Z'));
    await page.goto('/date-tools/date-difference', { waitUntil: 'load' });
    const first = page.getByLabel('سال تاریخ شروع', { exact: true });
    await expect(first).toBeVisible();
    const reject = page.getByRole('button', { name: 'رد همه', exact: true });
    if (await reject.isVisible()) await reject.click();
    await page.evaluate(() => document.fonts.ready);
    await expect(first).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.getByRole('button', { name: 'امروز برای تاریخ شروع' }).click();
    await expect(first).toHaveValue(/^[۰-۹]{4}$/);
    await page.getByRole('button', { name: 'امروز برای تاریخ پایان' }).click();
    await expect(page.getByText('۱ روز', { exact: true })).toBeVisible();
  });
}

for (const width of [390, 1440]) {
  test(`preserves early Base64 input at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });
    try {
      await page.goto('/tools/base64-tool', { waitUntil: 'commit' });
      const input = page.getByLabel('متن مورد نظر برای رمزگذاری', { exact: true });
      const text = 'سلام React 19';
      await input.fill(text);
      release();
      const encode = page.getByRole('button', { name: 'رمزگذاری', exact: true }).last();
      await expect(encode).toBeEnabled();
      await encode.click();
      await expect(input).toHaveValue(text);
      await expect(page.locator('pre')).toHaveText(Buffer.from(text).toString('base64'));
    } finally {
      release();
    }
  });

  test(`calculates with dates entered before hydration at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });

    try {
      await page.goto('/date-tools/date-difference', { waitUntil: 'commit' });
      const dates = [
        ['start-year', '۱۴۰۵'],
        ['start-month', '۱'],
        ['start-day', '۱'],
        ['end-year', '١٤٠٥'],
        ['end-month', '١'],
        ['end-day', '١١'],
      ] as const;
      for (const [id, value] of dates) {
        await page.locator(`#${id}`).fill(value);
      }
      release();
      await expect(page.locator('#date-result-heading')).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('معادل هفته:', { exact: false })).toContainText('۱ هفته و ۳ روز');
      await expect(page.getByText('با احتساب روز شروع و پایان', { exact: true })).toBeVisible();
      await expect(page.getByText('۱۱ روز', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'تاریخ شمسی', exact: true }).click();
      await expect(page.locator('#start-year')).toHaveValue('۱۴۰۵');

      await page.getByRole('button', { name: 'تاریخ میلادی', exact: true }).click();
      await expect(page.locator('#start-year')).toHaveValue('');
      await expect(page.locator('#date-result-heading')).toHaveCount(0);
    } finally {
      release();
    }
  });

  test(`enables the formal letter form only after draft initialization at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => {
      sessionStorage.setItem(
        'persian-tools.document-tab.v1.formal-letter',
        JSON.stringify({ mode: 'device', id: 'fl_fixture' }),
      );
      localStorage.setItem(
        'persian-tools.formal-letter.v1',
        JSON.stringify([
          {
            id: 'fl_fixture',
            data: {
              senderName: 'فرستنده نمونه',
              recipientName: 'گیرنده نمونه',
              letterType: 'request',
              subject: 'موضوع پیش‌نویس',
              salutation: 'با سلام و احترام',
              body: 'این متن نامه آزمایشی است.',
              closing: 'با سپاس',
              letterDate: '2026-12-12',
              templateId: 'formal',
              additionalParagraphs: [],
            },
            selectedPremiumParagraphs: [],
            createdAt: '2026-12-12T08:00:00Z',
            updatedAt: '2026-12-12T08:00:00Z',
          },
        ]),
      );
    });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });
    try {
      await page.goto('/writing-tools/formal-letter', { waitUntil: 'commit' });
      const subject = page.getByLabel('موضوع *', { exact: true });
      const preview = page.getByRole('button', { name: 'مشاهده پیش‌نمایش', exact: true });
      await expect(subject).toBeVisible();
      await expect(subject).toBeDisabled();
      await expect(preview).toBeDisabled();

      release();
      await expect(subject).toBeEnabled();
      await expect(preview).toBeEnabled();
      await expect(subject).toHaveValue('موضوع پیش‌نویس');
      await subject.fill('پیگیری درخواست نمونه');
      await preview.click();
      const iframe = page.frameLocator('iframe[title="پیش‌نمایش نامه اداری"]');
      await expect(iframe.locator('.subject-line')).toContainText('پیگیری درخواست نمونه');
      await expect(page.getByRole('button', { name: 'تأیید و دانلود', exact: true })).toBeVisible();
    } finally {
      release();
    }
  });

  test(`enables the work certificate only after draft initialization at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => {
      sessionStorage.setItem(
        'persian-tools.document-tab.v1.work-certificate',
        JSON.stringify({ mode: 'device', id: 'wc_fixture' }),
      );
      localStorage.setItem(
        'persian-tools.work-certificate.v1',
        JSON.stringify([
          {
            id: 'wc_fixture',
            data: {
              employeeName: 'کارمند پیش‌نویس',
              position: 'کارشناس نمونه',
              employerName: 'شرکت نمونه',
              startDate: '2025-03-01',
              isCurrent: true,
              issuerName: 'صادرکننده نمونه',
              issuerPosition: 'مدیر نمونه',
              certificateDate: '2026-03-01',
              templateId: 'formal',
            },
            createdAt: '2026-03-01T08:00:00Z',
            updatedAt: '2026-03-01T08:00:00Z',
          },
        ]),
      );
    });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });
    try {
      await page.goto('/career-tools/work-certificate', { waitUntil: 'commit' });
      const form = page.getByRole('group', { name: 'فرم گواهی سابقه کار' });
      const employee = page.getByLabel('نام و نام خانوادگی *', { exact: true });
      const preview = page.getByRole('button', { name: 'مشاهده پیش‌نمایش', exact: true });
      await expect(employee).toBeVisible();
      await expect(employee).toBeDisabled();
      await expect(form).toHaveAttribute('aria-busy', 'true');
      await expect(preview).toBeDisabled();
      await expect(page.getByRole('button', { name: 'پیش‌نمایش', exact: true })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'دانلود', exact: true })).toBeDisabled();

      release();
      await expect(employee).toBeEnabled();
      await expect(form).toHaveAttribute('aria-busy', 'false');
      await expect(employee).toHaveValue('کارمند پیش‌نویس');
      await employee.fill('کارمند آزمایشی');
      await preview.click();
      const iframe = page.frameLocator('iframe[title="پیش‌نمایش گواهی - formal"]');
      await expect(iframe.getByText('کارمند آزمایشی', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'تأیید و دانلود', exact: true })).toBeVisible();
    } finally {
      release();
    }
  });

  test(`preserves early salary values including clearing a default at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    let release = () => {};
    const scripts = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scripts;
      await route.continue();
    });
    try {
      await page.goto('/salary', { waitUntil: 'commit' });
      const salary = page.getByRole('textbox', { name: 'حقوق پایه (تومان)', exact: true });
      const days = page.getByRole('textbox', { name: 'روزهای کاری', exact: true });
      const otherValues = [
        ['salary-experience', '۲.۵', '2.5'],
        ['salary-overtime', '۳.۵', '3.5'],
        ['salary-night-overtime', '۴.۵', '4.5'],
        ['salary-holiday-overtime', '۵.۵', '5.5'],
        ['salary-mission-days', '۱.۵', '1.5'],
        ['salary-children', '۲.۵', '25'],
        ['salary-insured-days', '۷۲۰.۵', '7205'],
      ] as const;
      await salary.fill('۲۰۰۰۰۰۰۰');
      await days.fill('');
      for (const [id, entered] of otherValues) {
        await page.locator(`#${id}`).fill(entered);
      }
      release();
      await expect(page.getByTestId('salary-mode-switcher')).toHaveAttribute(
        'data-client-ready',
        'true',
      );
      await expect(salary).toHaveValue('20000000');
      await expect(days).toHaveValue('');
      for (const [id, , normalized] of otherValues) {
        await expect(page.locator(`#${id}`)).toHaveValue(normalized);
      }
      // The decimal/integer normalization cases above are deliberately not all
      // valid payroll inputs. Restore ordinary values before testing calculation.
      for (const [id] of otherValues) {
        await page.locator(`#${id}`).fill('0');
      }
      await days.fill('30');
      await page.getByRole('button', { name: 'محاسبه مجدد', exact: true }).click();
      await expect(salary).toHaveValue('20000000');
      await expect(
        page.getByRole('button', { name: 'کپی حقوق ناخالص', exact: true }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'بازنشانی فرم', exact: true }).click();
      await expect(salary).toHaveValue('15000000');
      await expect(days).toHaveValue('30');
    } finally {
      release();
    }
  });
}
