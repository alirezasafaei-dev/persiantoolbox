import { describe, expect, it } from 'vitest';
import { differenceInDays, isLeapJalali } from './date-tools.logic';
import { countdown, parseTarget, tehranToday, yearBoundaries } from './days-until';

const nowruz = { year: 2026, month: 3, day: 21 };

describe('days until a single date', () => {
  it('uses the Tehran calendar day on both sides of local midnight', () => {
    expect(tehranToday(new Date('2026-03-20T20:29:59.999Z'))).toBe('2026-03-20');
    expect(tehranToday(new Date('2026-03-20T20:30:00Z'))).toBe('2026-03-21');
    expect(tehranToday(new Date('2026-12-31T20:30:00Z'))).toBe('2027-01-01');
  });

  it.each(['۱۴۰۵/۱/۱', ' ١٤٠٥-۰۱-01 ', '۱۴۰۵۰۱۰۱', '1405/01/1'])(
    'reads a complete Persian date as a civil day: %s',
    (text) => expect(parseTarget(text, 'jalali')).toEqual(nowruz),
  );

  it('keeps elapsed weeks separate from the direction of the count', () => {
    expect(parseTarget('۲۰۲۶۰۳۲۱', 'gregorian')).toEqual(nowruz);
    expect(countdown(nowruz, nowruz)).toEqual({ days: 0, weeks: 0, remainder: 0 });
    const future = { ...nowruz, day: 31 };
    expect(countdown(nowruz, future)).toEqual({ days: 10, weeks: 1, remainder: 3 });
    expect(countdown(future, nowruz)).toEqual({ days: -10, weeks: 1, remainder: 3 });
    expect(
      countdown({ year: 2024, month: 2, day: 28 }, { year: 2024, month: 3, day: 1 }).days,
    ).toBe(2);
  });

  it.each([
    '',
    '١٤٠٤/١٢/٣٠',
    '۱۴۰۵/۷/۳۱',
    '1405/0/1',
    '1405/1/0',
    '1405/1-2',
    '1405011',
    '1/2/1405',
    '1405.01.01',
    '۱۴۰۵/۱/۱ پیام',
    '1405/01/01 00:00',
    '3178/01/01',
    '0000/01/01',
    '+14050101',
  ])('rejects invalid or ambiguous targets without guessing: %s', (text) =>
    expect(parseTarget(text, 'jalali')).toBeNull(),
  );

  it('applies the leap day rule for the selected calendar', () => {
    expect(parseTarget('2024/2/29', 'gregorian')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseTarget('2100/2/29', 'gregorian')).toBeNull();
    expect(parseTarget('2026/13/1', 'gregorian')).toBeNull();
    expect(parseTarget('1403/12/30', 'jalali')).toEqual({ year: 2025, month: 3, day: 20 });
  });

  it('keeps every valid four-digit Esfand and the following Nowruz one day apart', () => {
    const discrepancies: number[] = [];
    for (let year = 1000; year < 3177; year++) {
      const last = parseTarget(`${year}/12/${isLeapJalali(year) ? 30 : 29}`, 'jalali');
      const next = parseTarget(`${year + 1}/1/1`, 'jalali');
      if (!last || !next || differenceInDays(last, next) !== 1) {
        discrepancies.push(year);
      }
    }
    expect(discrepancies).toEqual([]);
  });

  it.each([1000, 1011, 1200, 1403, 1404, 1634, 1635, 2000, 3177])(
    'can display the first and final day of Jalali year %i without changing the entered date',
    (year) => {
      for (const [month, day] of [
        [1, 1],
        [6, 31],
        [7, 1],
        [12, isLeapJalali(year) ? 30 : 29],
      ] as const) {
        const gregorian = parseTarget(`${year}/${month}/${day}`, 'jalali');
        expect(gregorian && yearBoundaries(gregorian, 'jalali').today).toEqual({
          year,
          month,
          day,
        });
      }
    },
  );

  it.each([
    [2025, 3, 20, 1403, 30, 0],
    [2026, 3, 19, 1404, 29, 1],
    [2026, 3, 20, 1404, 29, 0],
    [2026, 3, 21, 1405, 29, 364],
  ])(
    'distinguishes the final Esfand day from the next Nowruz at %i/%i/%i',
    (year, month, day, jy, esfand, days) => {
      const bounds = yearBoundaries({ year, month, day }, 'jalali');
      expect(bounds.last).toEqual({ date: { year: jy, month: 12, day: esfand }, days });
      expect(bounds.next).toEqual({ date: { year: jy + 1, month: 1, day: 1 }, days: days + 1 });
    },
  );

  it('rolls Gregorian targets over correctly at the end of December', () => {
    const today = { year: 2024, month: 12, day: 31 };
    const bounds = yearBoundaries(today, 'gregorian');
    expect(bounds.last).toEqual({ date: today, days: 0 });
    expect(bounds.next).toEqual({ date: { year: 2025, month: 1, day: 1 }, days: 1 });
    const tomorrow = { year: 2025, month: 1, day: 1 };
    expect(yearBoundaries(tomorrow, 'gregorian').last.days).toBe(
      differenceInDays(tomorrow, { year: 2025, month: 12, day: 31 }),
    );
  });
});
