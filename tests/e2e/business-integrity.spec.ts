import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const key = 'persian-tools.business-drafts.v1';
const fixture = (id: string, day: number) => ({
  id,
  documentType: 'proforma',
  templateId: 'proforma',
  documentNumber: `DEMO-${day}`,
  documentDate: '2026-03-21',
  seller: { name: `فروشنده ${day}` },
  buyer: { name: 'خریدار نمونه' },
  items: [{ id: 'one', description: 'خدمات نمونه', quantity: 1, unitPrice: 90000 }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: `2026-02-0${day}T00:00:00.000Z`,
});
async function open(page: Page, type = 'proforma') {
  await page.goto(`/business-tools/document-studio?type=${type}`);
  const deny = page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true });
  if (await deny.isVisible()) await deny.click();
  await expect(page.locator('#فروشنده-name')).toBeVisible();
}
const next = (page: Page) => page.getByRole('button', { name: 'مرحله بعد', exact: true }).click();
const persisted = (page: Page) =>
  page.evaluate(
    (name) => JSON.parse(localStorage.getItem(name) ?? '[]') as ReturnType<typeof fixture>[],
    key,
  );
async function seed(page: Page) {
  await open(page);
  await page.evaluate(({ name, entries }) => localStorage.setItem(name, JSON.stringify(entries)), {
    name: key,
    entries: [fixture('one', 1), fixture('latest', 3), fixture('two', 2)],
  });
  await page.reload();
}

test('updating the latest existing draft at quota preserves its id and creation date through deletion', async ({
  page,
}) => {
  await seed(page);
  const seller = page.locator('#فروشنده-name');
  await expect(seller).toHaveValue('فروشنده 3');
  await seller.fill('اصلاح فروشنده');
  await next(page);
  await expect.poll(async () => (await persisted(page))[1]?.seller.name).toBe('اصلاح فروشنده');
  for (let n = 0; n < 2; n++) {
    await page.reload();
    await expect(seller).toHaveValue('اصلاح فروشنده');
    const rows = await persisted(page);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({ id: 'latest', createdAt: '2026-01-01T00:00:00.000Z' });
    await expect(page.getByText(/حداکثر ۳ پیش‌نویس/)).toHaveCount(0);
  }
  for (let i = 0; i < 4; i++) await next(page);
  await page.getByRole('button', { name: 'تأیید و دانلود', exact: true }).click();
  await page.getByRole('button', { name: 'حذف پیش‌نویس', exact: true }).click();
  await page.getByRole('button', { name: 'تأیید حذف', exact: true }).click();
  await expect.poll(async () => (await persisted(page)).map((r) => r.id)).toEqual(['one', 'two']);
  await page.reload();
  await expect(seller).toHaveValue('');
  await page.waitForTimeout(1250);
  expect((await persisted(page)).map((r) => r.id)).toEqual(['one', 'two']);
});

test('direct receipt requires an identifier, a real date and a valid national code before download', async ({
  page,
}, info) => {
  await open(page, 'receipt');
  await page.locator('#فروشنده-name').fill('دریافت‌کننده نمونه');
  const id = page.locator('#فروشنده-nationalId');
  await id.fill('۰۰۰۰۰۰۰۰۰۰');
  await next(page);
  await expect(page.getByRole('alert').filter({ hasText: 'کد ملی' }).first()).toBeVisible();
  await id.fill('۰۰۱۲۳۴۵۶۷۹');
  await next(page);
  await page.locator('#خریدار-name').fill('پرداخت‌کننده نمونه');
  await next(page);
  await page.getByPlaceholder('شرح کالا/خدمت').first().fill('خدمات آزمایشی');
  await page.getByLabel('قیمت واحد', { exact: true }).fill('750000');
  await next(page);
  const number = page.locator('#doc-number');
  await expect(number).toHaveValue(/^REC-/);
  await number.fill('   ');
  await page.locator('#doc-date').fill('');
  await next(page);
  await expect(page.getByRole('alert').filter({ hasText: 'شماره سند' }).first()).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'تاریخ سند' }).first()).toBeVisible();
  await number.fill('REC-QA');
  await page.locator('#doc-date').fill('2026-03-21');
  await page.getByLabel('روش پرداخت', { exact: true }).fill('پرداخت نقدی');
  await page.getByLabel('شماره پیگیری', { exact: true }).fill('REF-381');
  await page.getByLabel('شماره فاکتور مرتبط', { exact: true }).fill('INV-184');
  await next(page);
  await page.getByRole('button', { name: 'تأیید و دانلود' }).click();
  await page.getByLabel('تأیید سلب مسئولیت').check();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'دانلود HTML', exact: true }).click(),
  ]);
  const path = info.outputPath('receipt.html');
  await file.saveAs(path);
  const html = readFileSync(path, 'utf8');
  for (const s of [
    '۷۵۰,۰۰۰ تومان',
    'مبلغ دریافت‌شده',
    '۱۴۰۵/۰۱/۰۱',
    'پرداخت نقدی',
    'REF-381',
    'INV-184',
  ])
    expect(html).toContain(s);
  expect(html).not.toContain('مبلغ قابل پرداخت');
});

test('temporary draft, device copy and private mode remain distinct across reloads', async ({
  page,
}) => {
  await open(page, 'invoice');
  const seller = page.locator('#فروشنده-name');
  await seller.fill('فقط این تب');
  await page.reload();
  await expect(seller).toHaveValue('فقط این تب');
  expect(await persisted(page)).toEqual([]);
  await page.getByRole('button', { name: 'خاموش کردن ذخیره موقت' }).click();
  await seller.fill('موقت خصوصی');
  await page.reload();
  await expect(seller).toHaveValue('');
  await expect(page.getByText('ذخیره خودکار خاموش است.', { exact: false })).toBeVisible();
  await seller.fill('فروشنده ثابت');
  await page.getByRole('button', { name: 'ذخیره روی این دستگاه', exact: true }).click();
  await expect.poll(async () => (await persisted(page))[0]?.seller.name).toBe('فروشنده ثابت');
  await page.getByRole('button', { name: 'سند جدید', exact: true }).click();
  await expect(seller).toHaveValue('');
  await seller.fill('فروشنده دیگر');
  await page.getByRole('button', { name: 'ذخیره روی این دستگاه', exact: true }).click();
  expect(await persisted(page)).toHaveLength(2);
  const old = (await persisted(page))[0];
  if (!old) throw new Error('expected saved copy');
  await page.getByLabel('باز کردن پیش‌نویس دستگاه').selectOption(old.id);
  await expect(seller).toHaveValue('فروشنده ثابت');
  await seller.fill('فروشنده بازبینی‌شده');
  await page.reload();
  await expect(seller).toHaveValue('فروشنده بازبینی‌شده');
  expect((await persisted(page))[1]?.seller.name).toBe('فروشنده دیگر');
});

test('a failed delete keeps the recovered data and visibly reports failure', async ({ page }) => {
  await seed(page);
  await expect(page.locator('#فروشنده-name')).toHaveValue('فروشنده 3');
  await page.evaluate((name) => {
    const previous = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === name) throw new Error('test quota');
      previous.call(this, k, v);
    };
  }, key);
  await page.getByRole('button', { name: 'حذف پیش‌نویس', exact: true }).click();
  await page.getByRole('button', { name: 'تأیید حذف', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'حذف پیش‌نویس از دستگاه انجام نشد' }),
  ).toBeVisible();
  await expect(page.getByText('پیش‌نویس حذف شد.', { exact: true })).toHaveCount(0);
  expect(await persisted(page)).toHaveLength(3);
  await page.reload();
  await expect(page.locator('#فروشنده-name')).toHaveValue('فروشنده 3');
});

test('resume editing and deletion preserve the two-draft quota and cannot resurrect deleted work', async ({
  page,
}) => {
  const storageKey = 'persian-tools.career-drafts.v1';
  const base = {
    documentType: 'resume-fa',
    templateId: 'resume-fa',
    createdAt: '2026-03-16T12:00:00Z',
    experiences: [],
    education: [],
    skills: [],
    languages: [],
    projects: [],
    certifications: [],
  };
  const rows = [
    {
      ...base,
      id: 'active',
      profile: { fullName: 'رزومه اصلی' },
      updatedAt: '2026-03-18T12:00:00Z',
    },
    {
      ...base,
      id: 'older',
      profile: { fullName: 'رزومه قبلی' },
      updatedAt: '2026-03-17T12:00:00Z',
    },
  ];
  await page.goto('/career-tools/resume-builder?type=persian-resume');
  await page.getByRole('button', { name: 'رد همه کوکی‌ها', exact: true }).click();
  await page.evaluate(({ name, data }) => localStorage.setItem(name, JSON.stringify(data)), {
    name: storageKey,
    data: rows,
  });
  await page.reload();
  const field = page.locator('#profile-fullName');
  const read = () =>
    page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]') as typeof rows, storageKey);
  await expect(field).toHaveValue('رزومه اصلی');
  await field.fill('رزومه ویرایش شده');
  await page.reload();
  await expect(field).toHaveValue('رزومه ویرایش شده');
  const saved = await read();
  expect(saved).toHaveLength(2);
  expect(saved[0]).toMatchObject({ id: 'active', createdAt: base.createdAt });
  await field.fill('ویرایش پیش از حذف');
  await page.getByRole('button', { name: 'حذف پیش‌نویس', exact: true }).click();
  await page.getByRole('button', { name: 'تأیید حذف', exact: true }).click();
  await expect(field).toHaveValue('');
  await page.reload();
  await expect(field).toHaveValue('');
  await page.waitForTimeout(500);
  expect(await read()).toEqual([rows[1]]);
});

test('small screens keep the active step, fields and corrected validation in view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await open(page);
  await page.locator('#فروشنده-name').fill('فروشنده نمونه');
  await next(page);
  await page.locator('#خریدار-name').fill('خریدار نمونه');
  await next(page);
  const items = page.locator('table').first();
  const summary = page.locator('nav[aria-label="مراحل سند"] [aria-current="step"]:visible').first();
  await expect.soft(summary).toContainText('اقلام سند', { timeout: 1500 });
  expect
    .soft(await items.evaluate((el) => el.scrollWidth <= (el.parentElement?.clientWidth ?? 0) + 1))
    .toBe(true);
  for (const name of ['شرح کالا یا خدمت', 'تعداد', 'قیمت واحد']) {
    const field = page.getByLabel(name, { exact: true }).first();
    const box = await field.boundingBox();
    expect.soft(box?.width ?? 0).toBeGreaterThan(70);
    expect.soft((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 320).toBe(true);
  }
  await page.getByPlaceholder('شرح کالا/خدمت').first().fill('آزمون');
  await page.getByLabel('قیمت واحد', { exact: true }).first().fill('750000');
  await next(page);
  await page.locator('#doc-date').fill('2026-03-21');
  const end = page.getByLabel('پایان اعتبار پیش‌فاکتور');
  await end.fill('2026-03-19');
  await next(page);
  const error = page.getByRole('alert').filter({ hasText: 'پایان اعتبار' });
  await expect(error).toBeVisible();
  await end.fill('2026-03-28');
  await expect(error).toHaveCount(0, { timeout: 1500 });
  await expect(summary).toContainText('تنظیمات');
});

async function invalidField(field: Locator) {
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/[آ-ی]/);
  await expect
    .poll(() =>
      field.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return (
          target === el &&
          rect.top >= (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0)
        );
      }),
    )
    .toBe(true);
}

test('business fields keep local feedback, fractional quantities and grouped numbers across recovery', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await open(page);
  const seller = page.locator('#فروشنده-name');
  await page.locator('#فروشنده-nationalId').fill('۱۲۳');
  await page.locator('#فروشنده-phone').fill('ABC');
  await page.locator('#فروشنده-email').fill('no-mail');
  await next(page);
  await invalidField(seller);
  for (const id of ['nationalId', 'phone', 'email']) {
    const field = page.locator(`#فروشنده-${id}`);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(/[آ-ی]/);
    await field.fill('');
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  }
  await seller.fill('نمونه');
  await next(page);
  await page.locator('#خریدار-name').fill('دریافت کننده نمونه');
  await next(page);
  const quantity = page.getByLabel('تعداد', { exact: true });
  const price = page.getByLabel('قیمت واحد', { exact: true });
  await page.getByLabel('شرح کالا یا خدمت', { exact: true }).fill('خدمات آزمایشی');
  await quantity.fill('٢٫٥');
  await price.fill('۱۰٬۰۰۰');
  expect(
    await quantity.evaluate(
      (node: HTMLInputElement) => node.checkValidity() && !node.validity.stepMismatch,
    ),
  ).toBe(true);
  await expect(page.locator('tbody')).toContainText('۲۵,۰۰۰ تومان');
  for (const invalid of ['-2', '۱٬۲۳', '۲.۵.۲', 'NaN']) {
    await price.fill(invalid);
    await next(page);
    await invalidField(price);
    await expect(page.locator('tbody')).not.toContainText('۲۵,۰۰۰ تومان');
  }
  await price.fill('۱۰۰۰۰');
  await page.locator('#discount-percent').fill('۷');
  await page.locator('#tax-percent').fill('۳');
  await next(page);
  await page.locator('#doc-date').fill('2026-03-21');
  const end = page.locator('#doc-validUntil');
  await end.fill('2026-03-20');
  await next(page);
  await invalidField(end);
  await end.fill('2026-03-21');
  await next(page);
  const frame = page.frameLocator('iframe[title="پیش‌نمایش سند"]');
  await expect(frame.locator('.grand-total')).toContainText('۲۳,۹۴۷٫۵ تومان');
  await expect
    .poll(() =>
      frame.locator('.totals-box tr').evaluateAll((rows) => {
        if (rows.length !== 4) throw new Error('Expected four summary rows');
        return new Set(
          rows.map((r) => {
            if (r.children.length !== 2 || !r.lastElementChild)
              throw new Error('Expected two cells per total');
            return r.lastElementChild.getBoundingClientRect().x;
          }),
        ).size;
      }),
    )
    .toBe(1);
});

test('a full discount cannot reserve a credit or issue a zero receipt', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (new URL(req.url()).pathname === '/api/export/token') calls.push(req.method());
  });
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await open(page, 'receipt');
  await page.locator('#فروشنده-name').fill('دریافت کننده آزمایشی');
  await next(page);
  await page.locator('#خریدار-name').fill('پرداخت کننده آزمایشی');
  await next(page);
  await page.getByLabel('شرح کالا یا خدمت', { exact: true }).fill('پرداخت آزمایشی');
  await page.getByLabel('قیمت واحد', { exact: true }).fill('10000');
  const discount = page.locator('#discount-percent');
  await discount.fill('100');
  await page.locator('#tax-percent').fill('9');
  await next(page);
  await invalidField(discount);
  await expect(discount).toHaveAccessibleDescription(/رسید.*(?:صفر|مثبت)/);
  await expect(page.locator('#doc-number')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'تأیید و دانلود' })).toHaveCount(0);
  expect(calls).toEqual([]);
  expect(downloads).toEqual([]);
  await discount.fill('99.5');
  await next(page);
  await expect(page.locator('#doc-number')).toBeVisible();
  await next(page);
  await expect(
    page.frameLocator('iframe[title="پیش‌نمایش سند"]').locator('.grand-total'),
  ).toContainText('۵۴٫۵ تومان');
});

test('the category describes the invoice as a draft', async ({ page }) => {
  await page.goto('/business-tools');
  const card = page
    .locator('a[href*="document-studio?type=invoice"]')
    .filter({ hasText: 'فاکتور فروش' })
    .first();
  await expect(card).toContainText('پیش‌نویس');
  await expect(card).not.toContainText('سند رسمی فروش');
});

test('a legacy discounted receipt requires correction and a new preview after going back', async ({
  page,
}, info) => {
  await open(page, 'receipt');
  const old = {
    ...fixture('old-receipt', 3),
    documentType: 'receipt',
    templateId: 'receipt',
    documentNumber: 'RC-0001',
    invoiceReference: 'QA-INV-001',
    trackingNumber: '000019A',
    discountPercent: 100,
    taxPercent: 0,
    items: [{ id: 'one', description: 'خدمات نمونه', quantity: 1.5, unitPrice: 33333 }],
  };
  await page.evaluate(({ name, row }) => localStorage.setItem(name, JSON.stringify([row])), {
    name: key,
    row: old,
  });
  await page.reload();
  await expect(page.locator('#فروشنده-name')).toHaveValue(old.seller.name);
  await next(page);
  await next(page);
  await expect(page.locator('tbody')).toContainText('۴۹,۹۹۹٫۵ تومان');
  const discount = page.locator('#discount-percent');
  await next(page);
  await invalidField(discount);
  await expect(page.locator('iframe[title="پیش‌نمایش سند"]')).toHaveCount(0);
  await discount.fill('۰');
  await next(page);
  await next(page);
  const frame = page.frameLocator('iframe[title="پیش‌نمایش سند"]');
  await expect(frame.locator('.grand-total')).toContainText('۴۹,۹۹۹٫۵ تومان');
  const back = page.getByRole('button', { name: 'بازگشت', exact: true });
  await back.click();
  await back.click();
  const price = page.getByLabel('قیمت واحد', { exact: true });
  await price.fill('۱٬۲۳');
  await page.reload();
  await expect(page.locator('#فروشنده-name')).toHaveValue(old.seller.name);
  await next(page);
  await next(page);
  await expect(price).toHaveValue('۱٬۲۳');
  await next(page);
  await invalidField(price);
  await price.fill('۱٬۲۳۴٫۵');
  await next(page);
  await next(page);
  await expect(frame.locator('.grand-total')).toContainText('۱,۸۵۱٫۷۵ تومان');
  await page.getByRole('button', { name: 'تأیید و دانلود', exact: true }).click();
  await page.getByLabel('تأیید سلب مسئولیت').check();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'دانلود HTML', exact: true }).click(),
  ]);
  const path = info.outputPath('corrected-receipt.html');
  await file.saveAs(path);
  const html = readFileSync(path, 'utf8');
  for (const s of ['۱,۸۵۱٫۷۵ تومان', 'RC-0001', 'QA-INV-001', '000019A']) expect(html).toContain(s);
  expect(html).not.toContain('۴۹,۹۹۹٫۵ تومان');
  await expect.poll(async () => (await persisted(page)).map((r) => r.id)).toEqual(['old-receipt']);
});

test('an overlong national identifier is never silently shortened to a valid party id', async ({
  page,
}) => {
  await open(page, 'invoice');
  await page.locator('#فروشنده-name').fill('فروشنده آزمایشی');
  const id = page.locator('#فروشنده-nationalId');
  const valid = '۰۰۱۲۳۴۵۶۷۹';
  await id.fill(`${valid}۸`);
  await expect(id).toHaveValue(`${valid}۸`);
  await next(page);
  await invalidField(id);
  await expect(id).toHaveAccessibleDescription(/۱۰ رقمی/);
  await id.fill(valid);
  await next(page);
  await page.locator('#خریدار-name').fill('خریدار آزمایشی');
  await next(page);
  await page.getByLabel('شرح کالا یا خدمت', { exact: true }).fill('خدمات نمونه');
  await page.getByLabel('قیمت واحد', { exact: true }).fill('۱۰۰');
  const discount = page.locator('#discount-percent');
  const tax = page.locator('#tax-percent');
  await discount.fill('۱۰۰٫۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۱');
  await tax.fill('۱٬۲۳');
  await next(page);
  await invalidField(discount);
  await expect(tax).toHaveAttribute('aria-invalid', 'true');
  await discount.fill('۱۰۰');
  await next(page);
  await invalidField(tax);
  await tax.fill('۹');
  await next(page);
  await next(page);
  const frame = page.frameLocator('iframe[title="پیش‌نمایش سند"]');
  await expect(frame.locator('.party-box').first()).toContainText(valid);
  await expect(frame.locator('.grand-total')).toContainText('۰ تومان');
});

test('a late validation callback cannot move the next edit into another field', async ({
  page,
}) => {
  await open(page);
  await page.locator('#فروشنده-name').fill('فروشنده نمونه');
  await next(page);
  await page.locator('#خریدار-name').fill('خریدار نمونه');
  await next(page);
  await page.getByPlaceholder('شرح کالا/خدمت').first().fill('آزمون');
  await page.getByLabel('قیمت واحد', { exact: true }).first().fill('750000');
  await next(page);
  await page.locator('#doc-date').fill('2026-03-21');
  const end = page.locator('#doc-validUntil');
  const delivery = page.getByLabel('شرایط تحویل', { exact: true });
  await end.fill('2026-03-20');
  // Simulate moving to the delivery field immediately after the error appears,
  // before the next animation frame. Keep the browser's real focus and events.
  await delivery.evaluate((input) => {
    const expiry = document.getElementById('doc-validUntil');
    if (!expiry) throw new Error('Missing validity date');
    const observer = new MutationObserver(() => {
      if (expiry.getAttribute('aria-invalid') !== 'true') return;
      observer.disconnect();
      input.focus();
    });
    observer.observe(expiry, { attributes: true, attributeFilter: ['aria-invalid'] });
  });
  await next(page);
  await expect(end).toHaveAttribute('aria-invalid', 'true');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  await page.keyboard.insertText('دفتر فروش');
  await expect.soft(delivery).toBeFocused({ timeout: 1500 });
  await expect.soft(delivery).toHaveValue('دفتر فروش', { timeout: 1500 });
  await next(page);
  await expect(end).toBeFocused();
  await end.fill('2026-03-28');
  await page.getByLabel('شرایط پرداخت', { exact: true }).fill('در محل');
  await next(page);
  const preview = page.frameLocator('iframe[title="پیش‌نمایش سند"]').locator('body');
  await expect(preview).toContainText('دفتر فروش', { timeout: 3000 });
  await expect(preview).toContainText('در محل');
});
