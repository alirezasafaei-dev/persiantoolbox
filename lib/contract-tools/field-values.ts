import {
  isValidGregorianDate,
  isValidJalaliDate,
  jalaliToGregorian,
} from '@/features/date-tools/date-tools.logic';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { isValidIranianMobile, isValidNationalId } from '@/shared/utils/validation/iran';

// Keep separators until the grouping has been checked. A malformed price must not
// turn into a different, valid amount when punctuation is stripped.
export function contractNumber(value: string, decimal = false): number | null {
  const raw = toEnglishDigits(value.trim());
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw) || (!decimal && raw.includes('.'))) {
    return null;
  }
  const parsed = Number(raw.replaceAll(',', ''));
  return Number.isFinite(parsed) && parsed <= Number.MAX_SAFE_INTEGER ? parsed : null;
}

/** Subtract validated integer amounts in the caller's unit. Never round or coerce an invalid price. */
export function paymentBalance(price: string, advance: string) {
  const total = contractNumber(price);
  const paid = advance.trim() ? contractNumber(advance) : 0;
  if (total === null || total === 0 || paid === null || paid > total) {
    return null;
  }
  return { total, paid, remaining: total - paid };
}

export function contractPhone(value: string): boolean {
  const raw = toEnglishDigits(value.trim());
  if (!/^(?:\+98|\d)\d*(?:[ -]\d+)*$/.test(raw)) {
    return false;
  }
  return isValidIranianMobile(raw) || /^(?:0|\+98|0098)[1-8]\d{9}$/.test(raw.replace(/[ -]/g, ''));
}

export function contractNationalId(value: string): boolean {
  return /^\d{10}$/.test(toEnglishDigits(value.trim())) && isValidNationalId(value);
}

/** Compare civil dates, independent of the browser's timezone. Native date
 * fields use ISO Gregorian dates. Older Jalali drafts use slash-separated dates. */
export function contractDate(value: string): number | null {
  const match = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(toEnglishDigits(value.trim()));
  if (!match) {
    return null;
  }
  let date = { year: Number(match[1]), month: Number(match[3]), day: Number(match[4]) };
  if (match[2] === '/') {
    if (!isValidJalaliDate(date)) {
      return null;
    }
    date = jalaliToGregorian(date.year, date.month, date.day);
  } else if (!isValidGregorianDate(date)) {
    return null;
  }
  return date.year * 10000 + date.month * 100 + date.day;
}
