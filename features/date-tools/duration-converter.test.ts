import { describe, expect, it } from 'vitest';
import {
  convertDuration,
  durationUnits,
  type DurationUnit,
  type YearBasis,
} from './duration-converter';

function result(input: string, from: DurationUnit, to: DurationUnit, basis: YearBasis = 'mean') {
  const r = convertDuration(input, from, to, basis);
  if (!r.ok) throw new Error(r.message);
  return r;
}

describe('duration converter', () => {
  it.each([
    [' ۱۰۰ ', 'week', 'day', '۷۰۰ روز'],
    ['١٫٥', 'day', 'hour', '۳۶ ساعت'],
    ['.۵', 'hour', 'minute', '۳۰ دقیقه'],
    ['١٬٢٣٤٫5', 'minute', 'second', '۷۴٬۰۷۰ ثانیه'],
    ['1,000.25', 'hour', 'minute', '۶۰٬۰۱۵ دقیقه'],
    ['۰', 'day', 'week', '۰ هفته'],
    ['۵۲', 'week', 'day', '۳۶۴ روز'],
    ['۳۶۵٫۲۴۲۵', 'day', 'year', '۱ سال'],
    ['12', 'month', 'year', '۱ سال'],
    ['1', 'year', 'month', '۱۲ ماه'],
    ['1', 'month', 'day', '۳۰٫۴۳۶۸۷۵ روز'],
    ['1', 'year', 'second', '۳۱٬۵۵۶٬۹۵۲ ثانیه'],
    ['0.000000001', 'day', 'second', '۰٫۰۰۰۰۸۶۴ ثانیه'],
    ['999999999999.999999999', 'day', 'second', '۸۶٬۳۹۹٬۹۹۹٬۹۹۹٬۹۹۹٬۹۹۹٫۹۹۹۹۱۳۶ ثانیه'],
  ] as const)('converts %s %s to %s without binary float rounding', (raw, from, to, value) => {
    expect(result(raw, from, to).answer).toBe(value);
  });

  it('treats years and months as explicit conventions', () => {
    const common = result('۱', 'year', 'week', 'common');
    expect(common.answer).toBe('حدود ۵۲٫۱۴۲۸۵۷۱۴۳ هفته');
    expect(common.breakdown).toBe('۵۲ هفته و ۱ روز');
    expect(result('1', 'year', 'week', 'leap').breakdown).toBe('۵۲ هفته و ۲ روز');
    expect(result('1', 'year', 'week').breakdown).toBe(
      '۵۲ هفته و ۱ روز و ۵ ساعت و ۴۹ دقیقه و ۱۲ ثانیه',
    );
    expect(result('1', 'month', 'hour', 'common').answer).toBe('۷۳۰ ساعت');
    expect(result('1', 'month', 'hour', 'leap').answer).toBe('۷۳۲ ساعت');
    expect(result('400', 'year', 'day').answer).toBe('۱۴۶٬۰۹۷ روز');
  });

  it('retains the remainder, including fractional seconds, and never rounds a positive duration to zero', () => {
    expect(result('۱۵', 'day', 'week').breakdown).toBe('۲ هفته و ۱ روز');
    expect(result('۶۰٫۰۰۱', 'second', 'minute').breakdown).toBe('۱ دقیقه و ۰٫۰۰۱ ثانیه');
    expect(result('0.000000001', 'second', 'year').answer).toBe('کمتر از ۰٫۰۰۰۰۰۰۰۰۱ سال');
    expect(result('0', 'second', 'day').breakdown).toBe('۰ ثانیه');
    expect(result('1', 'day', 'day').answer).toBe('۱ روز');
  });

  it('keeps all unit choices consistent with one underlying duration', () => {
    for (const from of durationUnits) {
      for (const to of durationUnits) {
        const r = result('۱٫۵', from, to);
        expect(r.equivalents[to]).toBe(r.answer);
        expect(r.equivalents[from]).toMatch(/^۱٫۵ /);
        expect(r.breakdown).toBe(result('1.50', from, 'second').breakdown);
      }
    }
  });

  it.each([
    '',
    '  ',
    '-1',
    '−۱',
    '+1',
    '1,2',
    '۱٬۲۳',
    '1 ۲',
    '1.2.3',
    '1e5',
    '1/2',
    '۱ روز',
    '٬',
    '.',
    '0.',
    '۱۲،۵',
    '1234567890123',
    '0.1234567891',
    '1'.repeat(5000),
  ])('rejects invalid or unsupported input %#', (input) => {
    expect(convertDuration(input, 'day', 'week', 'mean')).toMatchObject({
      ok: false,
      message: expect.any(String),
    });
  });
});
