import { expect, type Page } from '@playwright/test';
import {
  contractMarker,
  leaseSample as lease,
  salonSample as salon,
  vehicleSample as vehicle,
  saleSample as sale,
} from '../../fixtures/contract-samples';

type Field = readonly [label: string, value: string, position?: number];
function propertyParties(isLease: boolean): Field[] {
  return [
    ['نام و نام خانوادگی *', isLease ? lease.landlordName : sale.sellerName],
    ['کد ملی *', sale.sellerNationalId],
    ['تلفن *', sale.sellerPhone],
    ['آدرس *', sale.sellerAddress],
    ['نام و نام خانوادگی *', isLease ? lease.tenantName : sale.buyerName, 1],
    ['کد ملی *', sale.buyerNationalId, 1],
    ['تلفن *', sale.buyerPhone, 1],
    ['آدرس *', sale.buyerAddress, 1],
    ['آدرس کامل ملک *', sale.propertyAddress],
    ['متراژ (متر مربع) *', sale.propertyArea],
    ['تاریخ تحویل *', sale.deliveryDate],
    ['روش پرداخت *', sale.paymentMethod],
  ];
}

const inputs = {
  'lease-agreement': [
    ...propertyParties(true),
    ['کد پستی', lease.propertyPostalCode ?? ''],
    ['تاریخ شروع *', lease.startDate],
    ['تاریخ پایان *', lease.endDate],
    ['مبلغ ودیعه (ریال) *', lease.depositAmount],
    ['اجاره ماهانه (ریال) *', lease.monthlyRent],
    ['روز پرداخت *', lease.paymentDay],
    ['اجازه اجاره مجدد', 'دارد'],
    ['شاهد دوم', 'شاهد نمونه دوم'],
  ],
  'sale-agreement': [
    ...propertyParties(false),
    ['قیمت کل (ریال) *', sale.salePrice],
    ['مبلغ بیعانه (ریال) *', sale.depositAmount],
    ['تاریخ قرارداد *', sale.contractDate],
    ['تاریخ تصرف *', sale.possessionDate],
  ],
  'salon-contract': [
    ['نام سالن', salon.salonName],
    ['نام مالک', salon.salonOwnerName],
    ['کد ملی مالک', salon.salonOwnerNationalId],
    ['تلفن مالک', salon.salonOwnerPhone],
    ['آدرس سالن', salon.salonAddress],
    ['نام کامل', salon.workerName],
    ['کد ملی', salon.workerNationalId],
    ['تلفن', salon.workerPhone],
    ['آدرس', salon.workerAddress],
    ['نوع خدمات', salon.serviceType],
    ['تاریخ شروع', salon.startDate],
    ['تاریخ پایان', salon.endDate],
    ['ساعت کاری', salon.workingHours],
    ['نوع حقوق', salon.salaryType],
    ['حقوق پایه (تومان)', salon.baseSalary],
    ['درصد کمیسیون', salon.commissionPercent],
    ['روز پرداخت', salon.paymentDay],
    ['تهیه‌کننده تجهیزات', salon.toolsProvidedBy],
    ['قوانین بهداشتی', salon.hygieneRules],
    ['حریم خصوصی مشتریان', salon.clientPrivacy],
    ['گواه دوم', 'شاهد نمونه دوم'],
  ],
  'vehicle-sale': [
    ['نام کامل', vehicle.sellerName],
    ['کد ملی', vehicle.sellerNationalId],
    ['تلفن', vehicle.sellerPhone],
    ['نام کامل', vehicle.buyerName, 1],
    ['کد ملی', vehicle.buyerNationalId, 1],
    ['تلفن', vehicle.buyerPhone, 1],
    ['سازنده', vehicle.vehicleMake],
    ['مدل', vehicle.vehicleModel],
    ['سال ساخت', vehicle.vehicleYear],
    ['شماره پلاک', vehicle.plateNumber],
    ['شماره شاسی', vehicle.chassisNumber],
    ['شماره موتور', vehicle.engineNumber],
    ['کارکرد (کیلومتر)', vehicle.mileage],
    ['نوع خودرو', vehicle.vehicleType],
    ['مبلغ فروش (تومان)', vehicle.salePrice],
    ['روش پرداخت', vehicle.paymentMethod],
    ['تاریخ پرداخت', vehicle.paymentDate],
    ['تاریخ تحویل', vehicle.deliveryDate],
    ['گواه دوم', 'شاهد نمونه دوم'],
  ],
} satisfies Record<string, Field[]>;

export const samples = [
  ['lease-agreement', 'اجاره ماهانه (ریال) *', '-125000000', lease.monthlyRent, '۱۲۵۰۰۰۰۰۰ ریال'],
  [
    'sale-agreement',
    'مبلغ بیعانه (ریال) *',
    '2000000000000',
    sale.depositAmount,
    'یک تریلیون و دویست و پنجاه میلیارد ریال',
  ],
  ['salon-contract', 'درصد کمیسیون', '۱۵۰', salon.commissionPercent, salon.clientPrivacy],
  ['vehicle-sale', 'سال ساخت', '۹۹۹۹', vehicle.vehicleYear, vehicle.engineNumber],
] as const;

export async function fillStandalone(page: Page, sample: (typeof samples)[number]) {
  const [tool, label, invalid, valid, output] = sample;
  const clickTab = async (name: string) => page.getByRole('button', { name, exact: true }).click();
  await clickTab('دانلود');
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByLabel('تأیید سلب مسئولیت')).toHaveCount(0);
  const fields: Field[] = inputs[tool];
  for (const [name, value, index = 0] of fields) {
    const field = page.getByLabel(name, { exact: true }).nth(index);
    if (await field.evaluate((node) => node.tagName === 'SELECT')) await field.selectOption(value);
    else await field.fill(value);
  }
  await page.getByLabel('توضیحات اضافی', { exact: true }).fill(contractMarker);
  const changed = page.getByLabel(label, { exact: true });
  await changed.fill(invalid);
  await clickTab('دانلود');
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'دانلود HTML' })).toHaveCount(0);
  await changed.fill(valid);
  await clickTab('پیش‌نمایش');
  const body = page.frameLocator('iframe[title^="پیش‌نمایش"]').locator('body');
  await expect(body).toContainText(contractMarker);
  await expect(body).toContainText(output);
  await expect(body).toContainText('۱۴۰۶/۱/۱۲');
  await clickTab('دانلود');
  await expect(page.getByRole('button', { name: 'دانلود HTML' })).toHaveCount(0);
  await page.getByLabel('تأیید سلب مسئولیت').check();
}
