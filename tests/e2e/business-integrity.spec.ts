import { test, expect, type Page } from '@playwright/test';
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
