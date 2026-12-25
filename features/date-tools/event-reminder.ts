import {
  parseDatePartsInput,
  isValidGregorianDate,
  isValidJalaliDate,
  jalaliToGregorian,
  gregorianToJalali,
  differenceInDays,
  type DateParts,
} from './date-tools.logic';
export type LocalEvent = {
  id: string;
  title: string;
  date: string;
  description: string;
  createdAt: number;
};
export const STORAGE_KEY = 'persian-tools.events.v1';
const formatDate = (d: DateParts) =>
  `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
function storedDate(date: string): DateParts | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  const [year, month, day] = date.split('-').map(Number);
  const parts = { year: year!, month: month!, day: day! };
  return isValidGregorianDate(parts) ? parts : null;
}
export function parseEventDate(value: string, mode: 'jalali' | 'gregorian'): string | null {
  const values = value.trim().split(/[-/]/);
  if (values.length !== 3) {
    return null;
  }
  const date = parseDatePartsInput({ year: values[0]!, month: values[1]!, day: values[2]! });
  if (!date) {
    return null;
  }
  if (mode === 'gregorian') {
    return isValidGregorianDate(date) ? formatDate(date) : null;
  }
  // Today's event list accepts contemporary Persian dates only until the shared historical engine is upgraded.
  // Round-trip guards prevent invalid Gregorian dates from older conversion implementations.
  if (!isValidJalaliDate(date)) {
    return null;
  }
  try {
    const result = jalaliToGregorian(date.year, date.month, date.day);
    if (!isValidGregorianDate(result)) {
      return null;
    }
    const back = gregorianToJalali(result.year, result.month, result.day);
    return back.year === date.year && back.month === date.month && back.day === date.day
      ? formatDate(result)
      : null;
  } catch {
    return null;
  }
}
export function displayEventDate(date: string): string {
  const parts = storedDate(date);
  if (!parts) {
    return date;
  }
  try {
    const j = gregorianToJalali(parts['year'], parts['month'], parts['day']);
    if (isValidJalaliDate(j) && parseEventDate(formatDate(j), 'jalali') === date) {
      return formatDate(j).replaceAll('-', '/');
    }
  } catch {}
  return date;
}
const tehranFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
export function daysUntil(date: string, now = new Date()): number {
  const target = storedDate(date);
  if (!target) {
    throw new Error('Invalid date');
  }
  const parts = Object.fromEntries(
    tehranFormatter.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return differenceInDays(
    { year: Number(parts['year']), month: Number(parts['month']), day: Number(parts['day']) },
    target,
  );
}
export function parseStoredEvents(raw: string | null): LocalEvent[] {
  if (raw === null) {
    return [];
  }
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) {
    throw new Error('Invalid event list');
  }
  const seen = new Set<string>();
  for (const e of data) {
    if (
      !e ||
      typeof e.id !== 'string' ||
      !e.id ||
      seen.has(e.id) ||
      typeof e.title !== 'string' ||
      typeof e.date !== 'string' ||
      !storedDate(e.date) ||
      typeof e.description !== 'string' ||
      !Number.isFinite(e.createdAt)
    ) {
      throw new Error('Invalid event data');
    }
    seen.add(e.id);
  }
  return data;
}
export function saveEventList(storage: Pick<Storage, 'setItem'>, events: LocalEvent[]) {
  storage.setItem(STORAGE_KEY, JSON.stringify(events));
}
