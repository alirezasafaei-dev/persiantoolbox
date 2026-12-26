import { describe, it, expect } from 'vitest';
import { lookupHoliday, annualSummary } from './holidays';

describe('published annual calendar', () => {
  it('checks the two actual 1405 errors and overlapping holidays', () => {
    expect(lookupHoliday('jalali', { year: 1405, month: 3, day: 6 })).toMatchObject({
      kind: 'known',
      titles: ['عید قربان'],
      friday: false,
      islamic: { year: 1447, month: 12, day: 10 },
    });
    expect(lookupHoliday('jalali', { year: 1405, month: 4, day: 4 })).toMatchObject({
      kind: 'known',
      titles: ['عاشورای حسینی'],
      friday: false,
    });
    expect(lookupHoliday('islamic', { year: 1447, month: 12, day: 18 })).toMatchObject({
      kind: 'known',
      titles: ['رحلت امام خمینی', 'عید غدیر'],
      jalali: { year: 1405, month: 3, day: 14 },
    });
    expect(lookupHoliday('islamic', { year: 1448, month: 2, day: 29 })).toMatchObject({
      kind: 'known',
      titles: ['شهادت امام رضا'],
      jalali: { year: 1405, month: 5, day: 22 },
    });
    expect(lookupHoliday('islamic', { year: 1448, month: 2, day: 30 })).toMatchObject({
      kind: 'invalid',
    });
  });
  it('counts unique days and separates weekly Fridays', () => {
    expect(annualSummary(1405)).toEqual({ dated: 26, fridays: 52, overlap: 3, total: 75 });
    expect(lookupHoliday('jalali', { year: 1405, month: 1, day: 7 })).toMatchObject({
      kind: 'known',
      titles: [],
      friday: true,
    });
  });
  it('distinguishes invalid, unknown and a verified normal date', () => {
    expect(lookupHoliday('jalali', { year: 1405, month: 12, day: 30 })).toEqual({
      kind: 'invalid',
    });
    expect(lookupHoliday('jalali', { year: 1407, month: 1, day: 1 })).toEqual({ kind: 'unknown' });
    expect(lookupHoliday('jalali', { year: 1405, month: 1, day: 5 })).toMatchObject({
      kind: 'known',
      titles: [],
      friday: false,
    });
    expect(lookupHoliday('islamic', { year: 1500, month: 1, day: 1 })).toEqual({ kind: 'unknown' });
  });
  it('uses actual adjacent annual calendars', () => {
    expect(lookupHoliday('jalali', { year: 1404, month: 1, day: 12 })).toMatchObject({
      kind: 'known',
      titles: ['روز جمهوری اسلامی', 'عید فطر (روز دوم)'],
    });
    expect(lookupHoliday('jalali', { year: 1406, month: 2, day: 27 })).toMatchObject({
      kind: 'known',
      titles: ['عید قربان'],
    });
  });
});
it('round trips every 1095 published date without duplicate lunar days or day >30', () => {
  const seen = new Set<string>();
  for (const year of [1404, 1405, 1406]) {
    for (let month = 1; month <= 12; month++) {
      for (let day = 1; day <= (month <= 6 ? 31 : month === 12 ? 29 : 30); day++) {
        const result = lookupHoliday('jalali', { year, month, day });
        expect(result.kind).toBe('known');
        if (result.kind !== 'known') throw new Error('Missing official date');
        expect(result.islamic.day).toBeGreaterThanOrEqual(1);
        expect(result.islamic.day).toBeLessThanOrEqual(30);
        const date = JSON.stringify(result.islamic);
        expect(seen.has(date)).toBe(false);
        seen.add(date);
        expect(lookupHoliday('islamic', result.islamic)).toEqual(result);
      }
    }
  }
  expect(seen.size).toBe(1095);
});
