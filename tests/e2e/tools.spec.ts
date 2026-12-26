import { test, expect, type Page } from '@playwright/test';

async function waitForSalaryPageReady(page: Page) {
  const modeSwitcher = page.getByTestId('salary-mode-switcher');
  await expect(modeSwitcher).toBeVisible();
  await expect(modeSwitcher).toHaveAttribute('data-client-ready', 'true');
  const consent = page.getByRole('dialog', { name: 'cookie consent' });
  await expect(consent).toBeVisible();
  await consent.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await expect(consent).toBeHidden();
}

async function recalculateSalary(page: Page) {
  const action = page.getByRole('button', { name: 'محاسبه مجدد', exact: true });
  await action.evaluate((element) =>
    element.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  await action.click();
}

function salaryResultRow(page: Page, label: string) {
  return page
    .locator('div')
    .filter({ hasText: new RegExp(`^${label}:`) })
    .first();
}

test.describe('Tool flows', () => {
  test('shows the same month-end age for Gregorian and localized Jalali input', async ({
    page,
    baseURL,
  }) => {
    const path = '/date-tools/age-calculator';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.setViewportSize({ width: 390, height: 900 });
    await page.clock.setFixedTime(new Date('2026-03-01T12:00:00Z'));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const gregorian = page.getByRole('button', { name: 'تولد میلادی', exact: true });
    await gregorian.click();
    await expect(gregorian).toHaveAttribute('aria-pressed', 'true');

    const year = page.getByLabel('سال تولد', { exact: true });
    const month = page.getByLabel('ماه تولد', { exact: true });
    const day = page.getByLabel('روز تولد', { exact: true });
    await year.fill('2000');
    await month.fill('1');
    await day.fill('31');
    const age = page.getByText('26 سال و 1 ماه و 1 روز', { exact: true });
    await expect(age).toBeVisible();
    await expect(page.getByText('۹٬۵۲۶', { exact: true })).toBeVisible();
    await expect(page.getByText(/بر پایهٔ تقویم میلادی محاسبه شده‌اند/)).toBeVisible();

    await page.getByRole('button', { name: 'تولد شمسی', exact: true }).click();
    await year.fill('۱۳۷۸');
    await month.fill('١١');
    await day.fill('۱۱');
    await expect(age).toBeVisible();
    await expect(page.getByText('۹٬۵۲۶', { exact: true })).toBeVisible();
    await expect(page.getByText(/تاریخ تولد شمسی:\s*1378\/11\/11/)).toBeVisible();
  });

  test('aligns the first day of a Persian calendar month with its weekday', async ({
    page,
    baseURL,
  }) => {
    const path = '/date-tools/persian-calendar';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.setViewportSize({ width: 390, height: 900 });
    await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
    const hydrationErrors: string[] = [];
    page.on('pageerror', (error) => {
      if (/hydrat|#418|#423|#425/i.test(error.message)) {
        hydrationErrors.push(error.message);
      }
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const firstDay = page.getByText('۱', { exact: true });
    const firstDayWeekday = () =>
      firstDay.evaluate((cell) => {
        const cells = Array.from(cell.parentElement?.children ?? []);
        return cells[(cells.indexOf(cell) - 7) % 7]?.textContent;
      });

    await expect.poll(firstDayWeekday).toBe('یکشنبه');
    await page.getByRole('button', { name: 'ماه قبل', exact: true }).click();
    await expect.poll(firstDayWeekday).toBe('جمعه');
    await page.getByRole('button', { name: 'امروز', exact: true }).click();
    await expect.poll(firstDayWeekday).toBe('یکشنبه');

    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 390, 412]) {
      await page.setViewportSize({ width, height: 900 });
      const overflowing = await firstDay.evaluate((cell) => {
        const headers = Array.from(cell.parentElement?.children ?? []).slice(0, 7);
        return headers
          .filter((header) => {
            const range = document.createRange();
            range.selectNodeContents(header);
            const text = range.getBoundingClientRect();
            const column = header.getBoundingClientRect();
            return text.left < column.left - 0.5 || text.right > column.right + 0.5;
          })
          .map((header) => header.textContent);
      });
      expect.soft(overflowing, `Weekday labels outside their columns at ${width}px`).toEqual([]);
    }
    expect(hydrationErrors).toEqual([]);
  });

  for (const width of [1440, 390]) {
    test(`gross-to-net salary updates for insured days at width ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/salary');
      await waitForSalaryPageReady(page);
      await page.locator('#salary-children').fill('۱');
      const insuredDays = page.locator('#salary-insured-days');
      const gross = page.locator('.salary-card-gross');
      await insuredDays.fill('۷۱۹');
      await recalculateSalary(page);
      await expect(gross).toBeVisible();
      const before = await gross.innerText();

      await insuredDays.fill('۷۲۰');
      await recalculateSalary(page);
      await expect(gross).toBeVisible();
      await expect(gross).not.toHaveText(before, { useInnerText: true });

      await insuredDays.fill('۷۱۹');
      await recalculateSalary(page);
      await expect(gross).toHaveText(before, { useInnerText: true });
    });

    test(`salary and tax deductions use verified 1405 rules at width ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/salary');
      await waitForSalaryPageReady(page);
      await page.locator('#salary-base').fill('۱۲۰۰۰۰۰۰۰');
      await page.getByRole('button', { name: 'تنظیمات بیشتر (اختیاری)', exact: true }).click();
      await page.getByRole('checkbox', { name: 'بن کارگری', exact: true }).uncheck();
      await page.getByRole('checkbox', { name: 'کمک هزینه حمل و نقل', exact: true }).uncheck();
      await recalculateSalary(page);
      await expect(page.locator('.salary-card-gross')).toContainText('۱۲۳٬۰۰۰٬۰۰۰');
      await expect(page.locator('.salary-card-net')).toContainText('۱۰۵٬۴۸۲٬۷۸۴');
      await expect(page.getByTestId('salary-partial-review')).toHaveCount(0);

      await page.locator('#salary-mission-days').fill('2');
      await recalculateSalary(page);
      await expect(page.locator('.salary-card-gross')).toContainText('۱۳۱٬۰۰۰٬۰۰۰');
      await expect(page.locator('.salary-card-net')).toContainText('۱۱۳٬۴۸۲٬۷۸۴');

      await page.locator('#salary-is-development-zone').check();
      await expect(page.getByText(/محاسبهٔ منطقه‌ای تا تأیید فهرست/)).toBeVisible();
      await expect(page.locator('.salary-card-net')).toBeHidden();
      await page.locator('#salary-is-development-zone').uncheck();
      await expect(page.getByText(/محاسبهٔ منطقه‌ای تا تأیید فهرست/)).toBeHidden();
      await expect(page.locator('.salary-card-net')).toContainText('۱۱۳٬۴۸۲٬۷۸۴');

      await page.goto('/tools/tax-calculator');
      await expect(page.getByTestId('tax-calculation-scope')).toBeVisible();
      await expect(page.locator('body')).toContainText('معافیت مالیاتی ماهانه: ۴۰ میلیون تومان');
      await page.locator('#annual-tax-income').fill('۶۰۰۰۰۰۰۰۰');
      await page.locator('#annual-tax-withheld').fill('۵۰۰۰۰۰۰');
      await expect(page.getByRole('region', { name: 'نتیجه مالیات سالانه' })).toContainText(
        '۱۲٬۰۰۰٬۰۰۰',
      );
      await expect(page.getByRole('region', { name: 'نتیجه مالیات سالانه' })).toContainText(
        '۷٬۰۰۰٬۰۰۰',
      );
      await page.locator('#annual-tax-withheld').fill('20000000');
      await expect(page.getByRole('region', { name: 'نتیجه مالیات سالانه' })).toContainText(
        '۸٬۰۰۰٬۰۰۰',
      );
      await page.locator('#annual-tax-income').fill('-1');
      await expect(page.getByRole('region', { name: 'نتیجه مالیات سالانه' })).toBeHidden();
      await expect(page.getByRole('alert').filter({ hasText: 'مبالغ سالانه' })).toBeVisible();
      await page.locator('#annual-tax-income').fill('600000000');
      await expect(page.getByRole('region', { name: 'نتیجه مالیات سالانه' })).toBeVisible();
      await page.locator('#tax-gross').fill('۱۵۰۰۰۰۰۰۰');
      const result = page.getByRole('region', { name: 'نتیجه محاسبه مالیات' });
      await expect(result).toContainText('۸٬۱۴۶٬۵۲۰');
      await expect(result).toContainText('۱۶٬۵۵۶٬۰۴۴');
      await expect(result).toContainText('۱۲۵٬۲۹۷٬۴۳۶');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
  test('salary counts worker food allowance once and labels estimates', async ({ page }) => {
    await page.goto('/salary');
    await waitForSalaryPageReady(page);
    await expect(
      page.getByText('برآورد ماهانه برای تبدیل حقوق ناخالص به خالص و خالص به ناخالص', {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole('textbox', { name: 'حقوق پایه (تومان)', exact: true }).fill('20000000');
    await recalculateSalary(page);
    await expect(page.locator('.salary-card-gross')).toContainText('۲۶٬۷۰۰٬۰۰۰');
    await page.getByRole('button', { name: 'تنظیمات بیشتر (اختیاری)', exact: true }).click();
    await page.getByRole('checkbox', { name: 'بن کارگری', exact: true }).uncheck();
    await recalculateSalary(page);
    await expect(page.locator('.salary-card-gross')).toContainText('۲۴٬۵۰۰٬۰۰۰');
  });
  test('salary calculator should render form and calculate action', async ({ page }) => {
    await page.goto('/salary');

    await expect(
      page.getByRole('heading', { name: 'محاسبه حقوق خالص و ناخالص ۱۴۰۵' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'محاسبه مجدد' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'حقوق پایه (تومان)' })).toBeVisible();
  });

  test('salary minimum wage flow should reflect 1405 baseline values', async ({ page }) => {
    await page.goto('/salary?mode=minimum-wage');
    await waitForSalaryPageReady(page);
    await expect(page.getByTestId('salary-partial-review')).toHaveCount(0);

    await expect(
      page.getByRole('heading', { name: 'محاسبه حقوق خالص و ناخالص ۱۴۰۵' }),
    ).toBeVisible();
    await expect(page.locator('[data-mode="minimum-wage"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('textbox', { name: 'حقوق پایه (تومان)' })).toBeHidden();

    await expect(page.getByRole('heading', { name: 'نتیجه محاسبه حداقل دستمزد' })).toBeVisible();
    await expect(salaryResultRow(page, 'حقوق پایه')).toContainText('۱۶٬۶۲۵٬۵۵۰');
    await expect(salaryResultRow(page, 'کمک هزینه مسکن')).toContainText('۳٬۰۰۰٬۰۰۰');
    await expect(salaryResultRow(page, 'کمک هزینه غذا')).toContainText('۲٬۲۰۰٬۰۰۰');
    await expect(salaryResultRow(page, 'حق اولاد')).toContainText('۰');
    await expect(salaryResultRow(page, 'حق تاهل')).toContainText('۰');
    await expect(salaryResultRow(page, 'پایه سنوات')).toContainText('۰');
    await expect(salaryResultRow(page, 'مجموع حقوق ناخالص')).toContainText('۲۱٬۸۲۵٬۵۵۰');
    await expect(salaryResultRow(page, 'بیمه')).toContainText('۱٬۵۲۷٬۷۸۹');
    await expect(salaryResultRow(page, 'حقوق خالص')).toContainText('۲۰٬۲۹۷٬۷۶۲');
    await page.locator('#salary-children').fill('1');
    await page.locator('#salary-insured-days').fill('719');
    await expect(salaryResultRow(page, 'حق اولاد')).toContainText('۰');
    await page.locator('#salary-insured-days').fill('720');
    await expect(salaryResultRow(page, 'حق اولاد')).toContainText('۱٬۶۶۲٬۵۵۵');
    await expect(salaryResultRow(page, 'بیمه')).toContainText('۱٬۵۲۷٬۷۸۹');
  });

  test('date tools conversion should update Gregorian output', async ({ page }) => {
    const response = await page.goto('/date-tools/shamsi-gregorian', {
      waitUntil: 'domcontentloaded',
    });

    const example = '۱ فروردین ۱۴۰۳ برابر با ۲۰ مارس ۲۰۲۴ است.';
    expect((await response?.text())?.includes(example), 'Example is present in the HTML').toBe(
      true,
    );
    await expect(page.getByText(example, { exact: true })).toBeVisible();

    const year = page.getByRole('textbox', { name: 'سال شمسی' });
    const month = page.getByRole('textbox', { name: 'ماه شمسی' });
    const day = page.getByRole('textbox', { name: 'روز شمسی' });

    await expect(year).toBeVisible();
    await expect(month).toBeVisible();
    await expect(day).toBeVisible();
    await year.fill('۱۴۰۳');
    await month.fill('۱');
    await day.fill('۱');

    await expect(page.getByRole('heading', { name: 'تاریخ میلادی' })).toBeVisible();
    await expect(page.getByText('2024-03-20', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'میلادی به شمسی' }).click();
    await page.getByRole('textbox', { name: 'سال میلادی' }).fill('٢٠٢٤');
    await page.getByRole('textbox', { name: 'ماه میلادی' }).fill('٣');
    await page.getByRole('textbox', { name: 'روز میلادی' }).fill('٢٠');
    await expect(page.getByText('1403/01/01', { exact: true })).toBeVisible();
  });

  test('date converter accepts a complete date on a phone and invalidates the previous result', async ({
    page,
    baseURL,
  }) => {
    const path = '/date-tools/shamsi-gregorian';
    const origin = new URL(path, baseURL).origin;
    await page.route('**/*', (route) => {
      const request = route.request();
      return new URL(request.url()).origin === origin && request.method() === 'GET'
        ? route.continue()
        : route.abort();
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date('2026-03-20T20:30:01Z'));
    const response = await page.goto(path);
    expect(await response?.text()).toContain('۱۰ فروردین ۱۴۰۳');
    await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
    const year = page.getByRole('textbox', { name: 'سال شمسی' });
    await expect(year).toBeInViewport({ ratio: 1 });
    await year.pressSequentially('14031230');
    const output = page.getByText('2025-03-20', { exact: true });
    await expect(output).toBeInViewport({ ratio: 1 });
    expect(
      await output.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.right - 3, box.y + box.height / 2));
      }),
    ).toBe(true);
    await year.fill('۱۴۰۴۱۲۳۰');
    await expect(page.getByText('2025-03-20', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/تاریخ واردشده معتبر نیست/)).toBeVisible();
    await page.getByRole('button', { name: 'امروز به وقت تهران' }).click();
    await expect(page.getByText('2026-03-21', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'میلادی به شمسی' }).click();
    await page.getByRole('textbox', { name: 'سال میلادی' }).fill('٢٠٢٤-٠٣-٢٠');
    await expect(page.getByText('1403/01/01', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test('pdf compress page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/compress/compress-pdf');
    await expect(page.getByRole('button', { name: 'فشرده سازی PDF' })).toBeVisible();
    await expect(page.locator('#compress-pdf-files')).toBeVisible();
  });

  test('pdf split page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/split/split-pdf');
    await expect(page.getByRole('button', { name: 'تقسیم صفحات' })).toBeVisible();
    await expect(page.locator('#split-pdf-file')).toBeVisible();
  });

  test('pdf extract pages page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/extract/extract-pages');
    await expect(page.getByRole('button', { name: 'استخراج صفحات' })).toBeVisible();
    await expect(page.locator('#extract-pages-file')).toBeVisible();
  });

  test('pdf delete pages page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/edit/delete-pages');
    await expect(page.getByRole('button', { name: 'حذف صفحات' })).toBeVisible();
    await expect(page.locator('#delete-pages-file')).toBeVisible();
  });

  test('pdf rotate pages page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/edit/rotate-pages');
    await expect(page.getByRole('button', { name: 'چرخش صفحات' })).toBeVisible();
    await expect(page.locator('#rotate-pages-file')).toBeVisible();
  });

  test('pdf reorder pages page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/edit/reorder-pages');
    await expect(page.getByRole('button', { name: 'جابجایی صفحات' })).toBeVisible();
    await expect(page.locator('#reorder-pages-file')).toBeVisible();
  });

  test('pdf merge page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/merge/merge-pdf');
    await expect(page.getByRole('button', { name: 'ادغام PDF' })).toBeVisible();
    await expect(page.locator('#merge-pdf-files')).toBeVisible();
  });

  test('pdf to image page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/convert/pdf-to-image');
    await expect(page.getByRole('button', { name: 'تبدیل به تصویر' })).toBeVisible();
    await expect(page.locator('#pdf-to-image-file')).toBeVisible();
  });

  test('image to pdf page should render primary action', async ({ page }) => {
    await page.goto('/pdf-tools/convert/image-to-pdf');
    await expect(page.getByRole('button', { name: 'تبدیل به PDF' })).toBeVisible();
    await expect(page.locator('#image-to-pdf-files')).toBeVisible();
  });
});
