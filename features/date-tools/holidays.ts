import { isValidJalaliDate, type DateParts } from './date-tools.logic';

// Source: month tables in the University of Tehran's published official calendars.
// Each lunar anchor is transcribed from a row of those tables (not tabular Hijri arithmetic).
// 1406 must use the edited final PDF. Date labels are concise descriptions, not full occasion text.
const sources = {
  1404: 'https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1404.pdf/4321b7e0-d043-78ca-49f5-fbfc911e7901?t=1729620775906',
  1405: 'https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1405.pdf/64228cbb-f4de-dc32-4d2b-57db3c8e322f?t=1761972997587',
  1406: 'https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1406-Edited.pdf/5544e23e-f7e7-50f7-4cbf-48ece1c607a2?t=1794908705458',
} as const;
type PublishedYear = keyof typeof sources;
type Anchor = readonly [
  month: number,
  day: number,
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
];
type Occasion = readonly [month: number, day: number, ...titles: string[]];
type YearTable = { start: string; anchors: readonly Anchor[]; days: readonly Occasion[] };
const fixed = [
  [1, 1, 'نوروز'],
  [1, 2, 'نوروز'],
  [1, 3, 'نوروز'],
  [1, 4, 'نوروز'],
  [1, 12, 'روز جمهوری اسلامی'],
  [1, 13, 'روز طبیعت'],
  [3, 14, 'رحلت امام خمینی'],
  [3, 15, 'قیام ۱۵ خرداد'],
  [11, 22, 'پیروزی انقلاب اسلامی'],
  [12, 29, 'ملی شدن صنعت نفت'],
] as const;
const names = {
  fitr: 'عید فطر',
  fitr2: 'عید فطر (روز دوم)',
  sadegh: 'شهادت امام جعفر صادق',
  qorban: 'عید قربان',
  ghadir: 'عید غدیر',
  tasua: 'تاسوعای حسینی',
  ashura: 'عاشورای حسینی',
  arbaeen: 'اربعین حسینی',
  prophet: 'رحلت پیامبر و شهادت امام حسن مجتبی',
  reza: 'شهادت امام رضا',
  askari: 'شهادت امام حسن عسکری',
  birth: 'میلاد پیامبر و امام جعفر صادق',
  fatima: 'شهادت حضرت فاطمه',
  aliBirth: 'میلاد امام علی',
  mabath: 'مبعث پیامبر',
  mahdi: 'میلاد امام زمان',
  aliDeath: 'شهادت امام علی',
};
const tables: Record<PublishedYear, YearTable> = {
  1404: {
    start: '2025-03-21',
    anchors: [
      [1, 1, 1446, 9, 20],
      [1, 11, 1446, 10, 1],
      [2, 9, 1446, 11, 1],
      [3, 7, 1446, 12, 1],
      [4, 6, 1447, 1, 1],
      [5, 4, 1447, 2, 1],
      [6, 3, 1447, 3, 1],
      [7, 2, 1447, 4, 1],
      [8, 1, 1447, 5, 1],
      [9, 1, 1447, 6, 1],
      [10, 1, 1447, 7, 1],
      [11, 1, 1447, 8, 1],
      [11, 30, 1447, 9, 1],
    ],
    days: [
      ...fixed,
      [1, 2, names.aliDeath],
      [1, 11, names.fitr],
      [1, 12, names.fitr2],
      [2, 4, names.sadegh],
      [3, 16, names.qorban],
      [3, 24, names.ghadir],
      [4, 14, names.tasua],
      [4, 15, names.ashura],
      [5, 23, names.arbaeen],
      [5, 31, names.prophet],
      [6, 2, names.reza],
      [6, 10, names.askari],
      [6, 19, names.birth],
      [9, 3, names.fatima],
      [10, 13, names.aliBirth],
      [10, 27, names.mabath],
      [11, 15, names.mahdi],
      [12, 20, names.aliDeath],
    ],
  },
  1405: {
    start: '2026-03-21',
    anchors: [
      [1, 1, 1447, 10, 1],
      [1, 30, 1447, 11, 1],
      [2, 28, 1447, 12, 1],
      [3, 26, 1448, 1, 1],
      [4, 25, 1448, 2, 1],
      [5, 23, 1448, 3, 1],
      [6, 22, 1448, 4, 1],
      [7, 20, 1448, 5, 1],
      [8, 20, 1448, 6, 1],
      [9, 20, 1448, 7, 1],
      [10, 20, 1448, 8, 1],
      [11, 19, 1448, 9, 1],
      [12, 19, 1448, 10, 1],
    ],
    days: [
      ...fixed,
      [1, 1, names.fitr],
      [1, 2, names.fitr2],
      [1, 25, names.sadegh],
      [3, 6, names.qorban],
      [3, 14, names.ghadir],
      [4, 3, names.tasua],
      [4, 4, names.ashura],
      [5, 13, names.arbaeen],
      [5, 21, names.prophet],
      [5, 22, names.reza],
      [5, 30, names.askari],
      [6, 8, names.birth],
      [8, 22, names.fatima],
      [10, 2, names.aliBirth],
      [10, 16, names.mabath],
      [11, 4, names.mahdi],
      [12, 9, names.aliDeath],
      [12, 19, names.fitr],
      [12, 20, names.fitr2],
    ],
  },
  1406: {
    start: '2027-03-21',
    anchors: [
      [1, 1, 1448, 10, 12],
      [1, 19, 1448, 11, 1],
      [2, 18, 1448, 12, 1],
      [3, 16, 1449, 1, 1],
      [4, 15, 1449, 2, 1],
      [5, 13, 1449, 3, 1],
      [6, 11, 1449, 4, 1],
      [7, 10, 1449, 5, 1],
      [8, 9, 1449, 6, 1],
      [9, 9, 1449, 7, 1],
      [10, 9, 1449, 8, 1],
      [11, 8, 1449, 9, 1],
      [12, 8, 1449, 10, 1],
    ],
    days: [
      ...fixed,
      [1, 14, names.sadegh],
      [2, 27, names.qorban],
      [3, 4, names.ghadir],
      [3, 24, names.tasua],
      [3, 25, names.ashura],
      [5, 3, names.arbaeen],
      [5, 11, names.prophet],
      [5, 12, names.reza],
      [5, 20, names.askari],
      [5, 29, names.birth],
      [8, 11, names.fatima],
      [9, 21, names.aliBirth],
      [10, 5, names.mabath],
      [10, 23, names.mahdi],
      [11, 28, names.aliDeath],
      [12, 8, names.fitr],
      [12, 9, names.fitr2],
    ],
  },
};
const offset = (month: number, day: number) =>
  (month <= 7 ? (month - 1) * 31 : 186 + (month - 7) * 30) + day - 1;
type KnownHoliday = {
  kind: 'known';
  jalali: DateParts;
  islamic: DateParts;
  gregorian: string;
  titles: string[];
  friday: boolean;
  source: string;
};
export type HolidayLookup = KnownHoliday | { kind: 'unknown' } | { kind: 'invalid' };
const key = ({ year, month, day }: DateParts) => `${year}/${month}/${day}`;
const solar = new Map<string, KnownHoliday>();
const lunar = new Map<string, KnownHoliday>();
// Three annual calendars are non-leap, as their final Esfand table explicitly ends on 29.
for (const year of [1404, 1405, 1406] as const) {
  const table = tables[year];
  const days = table.days;
  let current: Anchor = table.anchors[0]!;
  for (let month = 1; month <= 12; month++) {
    for (let day = 1; day <= (month <= 6 ? 31 : month === 12 ? 29 : 30); day++) {
      const anchor = table.anchors.find((a) => a[0] === month && a[1] === day);
      if (anchor) {
        current = anchor;
      }
      const elapsed = offset(month, day);
      const date = new Date(Date.parse(table.start) + elapsed * 86400000);
      const entry: KnownHoliday = {
        kind: 'known',
        jalali: { year, month, day },
        islamic: {
          year: current[2],
          month: current[3],
          day: current[4] + elapsed - offset(current[0], current[1]),
        },
        gregorian: date.toISOString().slice(0, 10),
        titles: days
          .filter((a) => a[0] === month && a[1] === day)
          .flatMap((a) => a.slice(2) as string[]),
        friday: date.getUTCDay() === 5,
        source: sources[year],
      };
      solar.set(key(entry.jalali), entry);
      lunar.set(key(entry.islamic), entry);
    }
  }
}
export function lookupHoliday(mode: 'jalali' | 'islamic', date: DateParts): HolidayLookup {
  if (![date.year, date.month, date.day].every(Number.isSafeInteger)) {
    return { kind: 'invalid' };
  }
  if (mode === 'jalali') {
    if (!isValidJalaliDate(date)) {
      return { kind: 'invalid' };
    }
    return solar.get(key(date)) ?? { kind: 'unknown' };
  }
  if (
    date.year < 1 ||
    date.year > 9666 ||
    date.month < 1 ||
    date.month > 12 ||
    date.day < 1 ||
    date.day > 30
  ) {
    return { kind: 'invalid' };
  }
  const found = lunar.get(key(date));
  if (found) {
    return found;
  }
  // A known month beginning and next known beginning determine a 29-day observed month.
  const nextMonth = date.month === 12 ? 1 : date.month + 1;
  const nextYear = date.month === 12 ? date.year + 1 : date.year;
  if (
    date.day === 30 &&
    lunar.has(key({ ...date, day: 1 })) &&
    lunar.has(key({ year: nextYear, month: nextMonth, day: 1 }))
  ) {
    return { kind: 'invalid' };
  }
  return { kind: 'unknown' };
}
export function annualSummary(year: number) {
  const rows = [...solar.values()].filter((d) => d.jalali.year === year);
  if (!rows.length) {
    return null;
  }
  const dated = rows.filter((d) => d.titles.length).length;
  const fridays = rows.filter((d) => d.friday).length;
  const overlap = rows.filter((d) => d.friday && d.titles.length).length;
  return { dated, fridays, overlap, total: dated + fridays - overlap };
}
export function getJalaliHoliday(date: DateParts) {
  const result = lookupHoliday('jalali', date);
  return result.kind === 'known' && result.titles.length
    ? { ...date, title: result.titles.join('، '), type: 'official' as const }
    : null;
}
export function getIslamicHoliday(date: DateParts) {
  const result = lookupHoliday('islamic', date);
  return result.kind === 'known' && result.titles.length
    ? { ...date, title: result.titles.join('، '), type: 'official' as const }
    : null;
}
