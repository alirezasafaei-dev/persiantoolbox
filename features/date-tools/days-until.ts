import { toEnglishDigits } from '@/shared/utils/numbers';
import {
  addDays,
  differenceInDays,
  isValidGregorianDate,
  isValidJalaliDate,
  isLeapJalali,
  jalaliYearStart,
  type DateParts,
} from './date-tools.logic';

export type CountdownCalendar = 'jalali' | 'gregorian';

const tehranFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tehran',
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// A stable snapshot for server rendering and the browser, regardless of the host's time zone.
export function tehranToday(now = new Date()): string {
  const parts = tehranFormatter.formatToParts(now);
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)?.value)
    .join('-');
}

export function parseTarget(value: string, calendar: CountdownCalendar): DateParts | null {
  const text = toEnglishDigits(value.trim());
  // A phone number pad may have no slash. Unseparated input must have all eight digits.
  const separated = /^([1-9]\d{3})([/-])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (!separated && !/^[1-9]\d{7}$/.test(text)) {
    return null;
  }

  const date = {
    year: Number(text.slice(0, 4)),
    month: Number(separated ? separated[3] : text.slice(4, 6)),
    day: Number(separated ? separated[4] : text.slice(6, 8)),
  };
  if (calendar === 'gregorian') {
    return isValidGregorianDate(date) ? date : null;
  }
  if (!isValidJalaliDate(date)) {
    return null;
  }
  return gregorianDay(date);
}

// Anchoring the year to its computed Nowruz avoids assuming an unbroken 33-year cycle.
function gregorianDay(date: DateParts) {
  const months = date.month - 1;
  const offset = 30 * months + Math.min(months, 6) + date.day - 1;
  return addDays(jalaliYearStart(date.year), offset);
}

export function jalaliDay(gregorian: DateParts): DateParts {
  // Gregorian January to early March belongs to the preceding Persian year.
  let year = Math.min(3177, gregorian.year - 621);
  let offset = differenceInDays(jalaliYearStart(year), gregorian);
  if (offset < 0) {
    year -= 1;
    offset = differenceInDays(jalaliYearStart(year), gregorian);
  }
  if (offset < 186) {
    return { year, month: 1 + Math.floor(offset / 31), day: 1 + (offset % 31) };
  }
  offset -= 186;
  return { year, month: 7 + Math.floor(offset / 30), day: 1 + (offset % 30) };
}

export function countdown(today: DateParts, target: DateParts) {
  const days = differenceInDays(today, target);
  return { days, weeks: Math.floor(Math.abs(days) / 7), remainder: Math.abs(days) % 7 };
}

export function yearBoundaries(today: DateParts, calendar: CountdownCalendar) {
  const jalali = calendar === 'jalali';
  const date = jalali ? jalaliDay(today) : today;
  const esfandDays = jalali && isLeapJalali(date.year) ? 30 : 29;
  const last = {
    year: date.year,
    month: 12,
    day: jalali ? esfandDays : 31,
  };
  const lastGregorian = jalali ? gregorianDay(last) : last;
  const days = differenceInDays(today, lastGregorian);
  return {
    today: date,
    last: { date: last, days },
    next: { date: { year: date.year + 1, month: 1, day: 1 }, days: days + 1 },
  };
}
