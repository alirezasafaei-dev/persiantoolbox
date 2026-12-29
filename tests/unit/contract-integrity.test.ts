import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateLease } from '@/lib/contract-lease/types';
import { validateSaleAgreement } from '@/lib/contract-sale/types';
import { validateSalon } from '@/lib/contract-salon/types';
import { validateVehicle } from '@/lib/contract-vehicle/types';
import { renderLease } from '@/lib/contract-lease/render';
import { renderSaleAgreement } from '@/lib/contract-sale/render';
import { renderSalonContract } from '@/lib/contract-salon/render';
import { renderVehicleContract } from '@/lib/contract-vehicle/render';
import * as leaseDates from '@/lib/contract-lease/calculations';
import * as saleDates from '@/lib/contract-sale/calculations';
import * as salonDates from '@/lib/contract-salon/calculations';
import * as vehicleDates from '@/lib/contract-vehicle/calculations';
import { leaseSample, saleSample, salonSample, vehicleSample } from '../fixtures/contract-samples';

afterEach(() => vi.useRealTimers());

describe('civil dates in the four standalone contracts', () => {
  for (const dates of [leaseDates, saleDates, salonDates, vehicleDates]) {
    it('keeps the legal day independent of timezone and uses Tehran today', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-03-20T20:30:01Z'));
      expect(dates.getCurrentDate()).toBe('2026-03-21');
      expect(dates.formatDate('2026-03-21')).toBe('۱۴۰۵/۱/۱');
      expect(dates.formatDate('2027-04-01')).toBe('۱۴۰۶/۱/۱۲');
      expect(dates.formatDate('2027-02-29')).toBe('');
      expect(dates.formatDate('2028-02-29')).not.toBe('');
    });
  }
});

describe('standalone document integrity', () => {
  it('accepts Persian, Arabic and grouped numbers, international phones and valid dates', () => {
    expect(validateLease(leaseSample)).toEqual([]);
    expect(validateSaleAgreement(saleSample)).toEqual([]);
    expect(validateSalon(salonSample)).toEqual([]);
    expect(validateVehicle(vehicleSample)).toEqual([]);
  });
  it.each([
    { landlordAddress: '   ' },
    { tenantAddress: '' },
    { landlordNationalId: '۱۲۳' },
    { tenantNationalId: '۰۰۰۰۰۰۰۰۰۰' },
    { tenantPhone: 'abc' },
    { landlordPhone: '000' },
    { propertyPostalCode: '۱۲۳' },
    { propertyPostalCode: '-۱۲۳۴۵۶۷۸۹۰' },
    { propertyArea: '-80' },
    { propertyArea: '0' },
    { startDate: '2027-02-29' },
    { endDate: '2027-03-30' },
    { deliveryDate: '2030-01-01' },
    { monthlyRent: '۱٬۰۰' },
    { depositAmount: '-500000000' },
    { paymentDay: '۳۲ هر ماه' },
    { depositAmount: '0', monthlyRent: '٠' },
    { paymentDay: '-2' },
  ])('rejects invalid lease %j', (patch) => {
    expect(validateLease({ ...leaseSample, ...patch })).not.toEqual([]);
  });
  it('permits a zero rent with a positive deposit, or vice versa', () => {
    expect(validateLease({ ...leaseSample, monthlyRent: '0' })).toEqual([]);
    expect(validateLease({ ...leaseSample, depositAmount: '0' })).toEqual([]);
  });
  it.each([
    { sellerNationalId: '123' },
    { buyerPhone: '000' },
    { buyerAddress: ' ' },
    { sellerAddress: '' },
    { propertyArea: '-90' },
    { salePrice: '0' },
    { salePrice: '9007199254740992' },
    { depositAmount: '200000000', salePrice: '100000000' },
    { depositAmount: '-5' },
    { deliveryDate: '2027-02-10' },
    { possessionDate: '2027-02-10' },
  ])('rejects inconsistent sale %j', (patch) => {
    expect(validateSaleAgreement({ ...saleSample, ...patch })).not.toEqual([]);
  });
  it.each([
    { salonOwnerNationalId: '123' },
    { workerPhone: 'abc' },
    { baseSalary: '-5000000' },
    { commissionPercent: '150' },
    { commissionPercent: '-1' },
    { commissionPercent: '' },
    { workingHours: '99' },
    { endDate: '2027-03-10' },
  ])('rejects inconsistent salon agreement %j', (patch) => {
    expect(validateSalon({ ...salonSample, ...patch })).not.toEqual([]);
  });
  it.each([
    { buyerNationalId: '123' },
    { sellerPhone: 'abc' },
    { vehicleYear: '9999' },
    { plateNumber: 'ABC' },
    { plateNumber: '۱۲ ب ۳۴۵ ایران ۰۰' },
    { plateNumber: '۰۰الف۳۴۵۶۷' },
    { chassisNumber: 'x' },
    { engineNumber: 'y' },
    { mileage: '-100' },
    { salePrice: '-700000000' },
    { paymentDate: '2026-02-30' },
  ])('rejects inconsistent vehicle sale %j', (patch) => {
    expect(validateVehicle({ ...vehicleSample, ...patch })).not.toEqual([]);
  });

  it('keeps supported plate groups and checks the motorcycle format separately', () => {
    expect(validateVehicle({ ...vehicleSample, plateNumber: '۱۲ الف ۳۴۵ ایران ۶۷' })).toEqual([]);
    expect(
      validateVehicle({ ...vehicleSample, vehicleType: 'موتورسیکلت', plateNumber: '۱۲۳-۴۵۶۷۸' }),
    ).toEqual([]);
    expect(
      validateVehicle({
        ...vehicleSample,
        vehicleType: 'موتورسیکلت',
        plateNumber: '۱۲ ب ۳۴۵ ایران ۶۷',
      }),
    ).not.toEqual([]);
  });

  it('keeps rial amounts in rials and safely renders selected conditions', () => {
    const html = renderLease(leaseSample, { watermark: false, premiumClauses: ['sublease'] });
    expect(html).toContain('۵۰۰۰۰۰۰۰۰۰ ریال');
    expect(html).toContain('۱۲۵۰۰۰۰۰۰ ریال');
    expect(html).not.toContain('تومان');
    expect(html).toContain('اجاره مجدد:');
    expect(html).toContain('دارد');
    expect(html).not.toContain('مستأجر حق ندارد ملک');
    expect(html).toContain('شاهد نمونه دوم');
    expect(
      renderLease({ ...leaseSample, monthlyRent: '<fake-tag>' }, { watermark: true }),
    ).not.toContain('<fake-tag>');
  });
  it('keeps the amount in words in sync with all accepted digits and scales', () => {
    expect(saleDates.numberToWords(saleSample.salePrice)).toBe(
      'یک تریلیون و دویست و پنجاه میلیارد',
    );
    expect(saleDates.numberToWords('۰٬۰۰۰')).toBe('صفر');
    expect(saleDates.numberToWords('۱۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰')).toBe('یک کوادریلیون');
    expect(saleDates.numberToWords('100.01')).toBe('');
    expect(renderSaleAgreement(saleSample, { watermark: false })).toContain(
      'یک تریلیون و دویست و پنجاه میلیارد ریال',
    );
  });
  it('includes salon terms and a second witness even without the first', () => {
    const html = renderSalonContract({ ...salonSample, clientPrivacy: 'حریم <نمونه>' });
    expect(html).toContain('حریم &lt;نمونه&gt;');
    expect(html).toContain('ضدعفونی پس از هر نوبت');
    expect(html).not.toContain('_rules');
    expect(html).toContain('تهیه‌کننده تجهیزات');
    expect(html).not.toContain('تجهیزات و مواد مورد نیاز را در اختیار کارمند قرار دهد');
    expect(html).toContain('شاهد نمونه دوم');
    expect(renderVehicleContract(vehicleSample)).toContain('شاهد نمونه دوم');
  });
});
