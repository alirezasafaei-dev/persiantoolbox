import { convertDate } from '@/features/date-tools/date-tools.logic';
import { toEnglishDigits } from '@/shared/utils/numbers';
export { tehranToday as getCurrentDate } from '@/features/date-tools/days-until';

export function toPersianDigits(num: number | string): string {
  return toEnglishDigits(String(num))
    .replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit)
    .replaceAll(',', '٬')
    .replaceAll('.', '٫');
}

// A native date input gives a civil day. Do not shift it through browser local time.
export function civilDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toEnglishDigits(value.trim()));
  if (!match) {
    return null;
  }
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const converted = convertDate({ date, from: 'gregorian', to: 'jalali' });
  if (!converted.ok) {
    return null;
  }
  return { order: date.year * 10000 + date.month * 100 + date.day, ...converted.data };
}

export function formatDate(value: string): string {
  const date = civilDay(value);
  return date ? toPersianDigits([date.year, date.month, date.day].join('/')) : '';
}
