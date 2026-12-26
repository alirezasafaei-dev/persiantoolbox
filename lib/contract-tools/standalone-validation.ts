import { toEnglishDigits } from '@/shared/utils/numbers';
import { civilDay } from './civil-date';
import { contractNationalId, contractNumber, contractPhone } from './field-values';

export function checkParty(
  errors: string[],
  label: string,
  id: string,
  phone: string,
  requiredAddress?: string,
) {
  if (id.trim() && !contractNationalId(id)) {
    errors.push(`کد ملی ${label} معتبر نیست`);
  }
  if (phone.trim() && !contractPhone(phone)) {
    errors.push(`تلفن ${label} معتبر نیست`);
  }
  if (requiredAddress !== undefined && !requiredAddress.trim()) {
    errors.push(`آدرس ${label} الزامی است`);
  }
}

export function checkAmount(
  errors: string[],
  label: string,
  raw: string,
  { positive = false, decimal = false }: { positive?: boolean; decimal?: boolean } = {},
) {
  if (!raw.trim()) {
    return null;
  }
  const number = contractNumber(raw, decimal);
  if (number === null || (positive && number === 0)) {
    const kind = decimal ? 'عدد' : 'عدد صحیح';
    errors.push(`${label} باید ${kind} ${positive ? 'مثبت' : 'صفر یا بزرگ‌تر'} باشد`);
    return null;
  }
  return number;
}

export function checkDate(errors: string[], label: string, raw: string) {
  if (!raw.trim()) {
    return null;
  }
  const date = civilDay(raw);
  if (!date) {
    errors.push(`${label} معتبر نیست`);
  }
  return date?.order ?? null;
}

export function checkTerm(errors: string[], startDate: string, endDate: string) {
  const start = checkDate(errors, 'تاریخ شروع', startDate);
  const end = checkDate(errors, 'تاریخ پایان', endDate);
  if (start !== null && end !== null && end <= start) {
    errors.push('تاریخ پایان باید بعد از تاریخ شروع باشد');
  }
  return end;
}

export function checkPaymentDay(errors: string[], value: string) {
  const raw = toEnglishDigits(value.trim());
  // Keep written schedules such as «پایان هر ماه». Check any numeric day explicitly.
  if (!/\d/.test(raw)) {
    return;
  }
  const day = /^(?:روز\s+)?(\d{1,2})(?:\s+(?:ام|هر ماه|ماهِ? جاری|ماه))?$/.exec(raw);
  if (!day || Number(day[1]) < 1 || Number(day[1]) > 31) {
    errors.push('روز پرداخت را بین ۱ تا ۳۱ وارد کنید یا برنامه پرداخت را به حروف بنویسید');
  }
}
