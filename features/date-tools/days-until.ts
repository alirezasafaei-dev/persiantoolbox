import {
  gregorianToJalali,
  differenceInDays,
  isValidGregorianDate,
  isValidJalaliDate,
  isLeapJalali,
  jalaliToGregorian,
  parseDatePartsInput,
  splitDateInput,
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
  const parts = splitDateInput(value);
  const date = parts && parseDatePartsInput(parts);
  if (!date || date.year < 1000) {
    return null;
  }

  if (calendar === 'gregorian') {
    return isValidGregorianDate(date) ? date : null;
  }
  if (!isValidJalaliDate(date)) {
    return null;
  }
  return gregorianDay(date);
}

function gregorianDay(date: DateParts) {
  return jalaliToGregorian(date.year, date.month, date.day);
}

export function jalaliDay(date: DateParts) {
  return gregorianToJalali(date.year, date.month, date.day);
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
