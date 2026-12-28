import { describe, expect, it } from 'vitest';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { renderSaleAgreement } from '@/lib/contract-sale/render';
import { validateSaleAgreement } from '@/lib/contract-sale/types';
import { renderSalonContract } from '@/lib/contract-salon/render';
import { validateSalon } from '@/lib/contract-salon/types';
import { renderVehicleContract } from '@/lib/contract-vehicle/render';
import { validateVehicle } from '@/lib/contract-vehicle/types';
import { renderLease } from '@/lib/contract-lease/render';
import { leaseSample, saleSample, salonSample, vehicleSample } from '../fixtures/contract-samples';

describe('salon compensation in the document used for all exports', () => {
  it.each(['ثابت', 'حقوق ثابت'])(
    'keeps only the active base in %s, including older drafts',
    (salaryType) => {
      const data = { ...salonSample, salaryType, commissionPercent: '۲۵' };
      const html = renderSalonContract(data);
      expect(html).toContain('۵٬۰۰۰٬۰۰۰ تومان');
      expect(html).not.toContain('درصد کمیسیون');
      expect(html).not.toContain('۲۵٪');
      expect(validateSalon({ ...data, commissionPercent: '-9' })).toEqual([]);
      expect(validateSalon({ ...data, baseSalary: '0' }).join()).toContain('حقوق پایه');
    },
  );

  it('accepts commission alone without a base, including an inactive invalid base', () => {
    const data = { ...salonSample, salaryType: 'کمیسیون', commissionPercent: '۲۵' };
    for (const baseSalary of ['', '-1', '12345678']) {
      const current = { ...data, baseSalary };
      expect(validateSalon(current)).toEqual([]);
      const html = renderSalonContract(current);
      expect(html).not.toContain('حقوق پایه');
      expect(html).not.toContain('۱۲۳۴۵۶۷۸');
      expect(html).toContain('۲۵٪');
    }
    for (const commissionPercent of ['', '۰', '-1', '١٠٠٫٠١']) {
      expect(validateSalon({ ...data, commissionPercent }).join()).toContain('درصد کمیسیون');
    }
    expect(validateSalon({ ...data, commissionPercent: '١٠٠' })).toEqual([]);
  });

  it('requires both for mixed pay and rejects unrecognized restored choices', () => {
    const html = renderSalonContract(salonSample);
    expect(html).toContain('۵٬۰۰۰٬۰۰۰ تومان');
    expect(html).toContain('۱۲٫۵٪');
    expect(validateSalon({ ...salonSample, baseSalary: '' }).join()).toContain('حقوق پایه');
    expect(validateSalon({ ...salonSample, salaryType: 'ساختگی' }).join()).toContain('نوع حقوق');
  });

  it('keeps overtime opt-in and requires consent under normal conditions', () => {
    const clause = renderSalonContract(salonSample, {
      watermark: false,
      selectedClauses: ['overtime'],
    });
    expect(clause).toContain('در شرایط عادی');
    expect(clause).toContain('رضایت');
    expect(clause).toContain('قانون');
    expect(clause).not.toContain('متعهد به اضافه‌کاری');
    expect(renderSalonContract(salonSample)).not.toContain('در شرایط عادی');
  });
});

describe('sale agreement consistency checks in exported documents', () => {
  it('flags matching IDs across scripts and distinguishes possession before delivery from invalid dates', () => {
    const data = {
      ...saleSample,
      buyerNationalId: toEnglishDigits(saleSample.sellerNationalId),
      contractDate: '2027-03-01',
      possessionDate: '2027-03-03',
      deliveryDate: '2027-03-10',
    };
    expect(validateSaleAgreement(data)).toEqual([]);
    const html = renderSaleAgreement(data, { watermark: false });
    expect(html).toContain('کد ملی فروشنده و خریدار یکسان است');
    expect(html).toContain('نمایندگی');
    expect(html).toContain('تاریخ تصرف پیش از تاریخ تحویل');
    const resolved = renderSaleAgreement(
      { ...data, buyerNationalId: saleSample.buyerNationalId, possessionDate: data.deliveryDate },
      {},
    );
    expect(resolved).not.toContain('کد ملی فروشنده و خریدار یکسان است');
    expect(resolved).not.toContain('تاریخ تصرف پیش از تاریخ تحویل');
  });

  it('derives the exact balance in rials and omits the deposit clause when there is no deposit', () => {
    const data = { ...saleSample, salePrice: '۱۲۳٬۴۵۶٬۷۸۹', depositAmount: '۲۳۴۵۶۷۸۹' };
    const html = renderSaleAgreement(data, {});
    expect(html).toContain('مانده');
    expect(html).toContain('۱۰۰۰۰۰۰۰۰ ریال');
    expect(html).toContain('ضبط می‌شود');
    expect(renderSaleAgreement({ ...data, depositAmount: '۰' }, {})).not.toContain('ضبط می‌شود');
    expect(renderSaleAgreement({ ...data, depositAmount: data.salePrice }, {})).toMatch(
      /مانده[^<]*<\/span>\s*<span[^>]*>۰ ریال/,
    );
  });

  it('identifies incomplete vehicle drafts even without a watermark and avoids unspecified advance terms', () => {
    const data = {
      ...vehicleSample,
      chassisNumber: ' ',
      engineNumber: '',
      sellerAddress: '',
      buyerAddress: '',
      paymentDate: '',
      deliveryDate: '',
    };
    const html = renderVehicleContract(data, { watermark: false });
    expect(html).toContain('پیش‌نویس ناقص');
    for (const field of [
      'شماره شاسی',
      'شماره موتور',
      'آدرس فروشنده',
      'آدرس خریدار',
      'تاریخ پرداخت',
      'تاریخ تحویل',
    ]) {
      expect(html).toContain(field);
    }
    expect(html).not.toContain('پیش‌پرداخت عودت');
    expect(renderVehicleContract(vehicleSample)).not.toContain('پیش‌نویس ناقص');
  });

  it('reconciles an explicit vehicle advance against the price in tomans', () => {
    const data = { ...vehicleSample, salePrice: '۱۲۳٬۴۵۶٬۷۸۹', advancePayment: '۲۳۴۵۶۷۸۹' };
    expect(validateVehicle(data)).toEqual([]);
    const html = renderVehicleContract(data);
    expect(html).toContain('پیش‌پرداخت عودت');
    expect(html).toContain('۲۳۴۵۶۷۸۹ تومان');
    expect(html).toContain('۱۰۰۰۰۰۰۰۰ تومان');
    for (const advancePayment of ['-1', '12.3', '۱۲۳۴۵۶۷۹۰']) {
      const patched = { ...data, advancePayment };
      expect(validateVehicle(patched).join()).toContain('پیش‌پرداخت');
    }
    expect(renderVehicleContract({ ...data, advancePayment: '۰' })).not.toContain(
      'پیش‌پرداخت عودت',
    );
  });
});

it('isolates phone fields from Persian labels while preserving the original grouping', () => {
  const phone = '+98 900 000 0001';
  const documents = [
    renderSalonContract({ ...salonSample, workerPhone: phone }),
    renderVehicleContract({ ...vehicleSample, buyerPhone: phone }),
    renderSaleAgreement({ ...saleSample, buyerPhone: phone }, {}),
    renderLease({ ...leaseSample, tenantPhone: phone }, {}),
  ];
  for (const html of documents) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(
      Array.from(doc.querySelectorAll('[dir="ltr"]')).some((node) => node.textContent === phone),
    ).toBe(true);
  }
});
