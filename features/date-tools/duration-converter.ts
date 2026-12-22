import { toEnglishDigits } from '@/shared/utils/numbers/number';

export const durationUnits = ['week', 'day', 'year', 'month', 'hour', 'minute', 'second'] as const;
export type DurationUnit = (typeof durationUnits)[number];
export const unitNames: Record<DurationUnit, string> = {
  week: 'هفته',
  day: 'روز',
  month: 'ماه',
  year: 'سال',
  hour: 'ساعت',
  minute: 'دقیقه',
  second: 'ثانیه',
};

export const yearNames = {
  mean: 'میانگین میلادی (۳۶۵٫۲۴۲۵ روز)',
  common: 'سال عادی (۳۶۵ روز)',
  leap: 'سال کبیسه (۳۶۶ روز)',
} as const;
export type YearBasis = keyof typeof yearNames;

const scale = 1_000_000_000n;
const day = 86_400n;
const week = 7n * day;
// Each convention, including one twelfth of its year, is a whole number of seconds.
const years = { mean: (146_097n * day) / 400n, common: 365n * day, leap: 366n * day };

function parseAmount(input: string) {
  if (input.length > 48) {
    return null;
  }
  const raw = toEnglishDigits(input).trim();
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,9})?|\.\d{1,9})$/.test(raw)) {
    return null;
  }
  const [whole = '', fraction = ''] = raw.replaceAll(',', '').split('.');
  if (whole.length > 12) {
    return null;
  }
  return BigInt(whole + fraction.padEnd(9, '0'));
}

function decimal(scaled: bigint) {
  const integer = (scaled / scale).toLocaleString('fa-IR');
  const fraction = (scaled % scale).toString().padStart(9, '0').replace(/0+$/, '');
  if (!fraction) {
    return integer;
  }
  return `${integer}٫${fraction.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(digit)))}`;
}

function quantity(nanos: bigint, secondsPerUnit: bigint) {
  if (nanos > 0n && nanos < secondsPerUnit) {
    return 'کمتر از ۰٫۰۰۰۰۰۰۰۰۱';
  }
  const rounded = (nanos + secondsPerUnit / 2n) / secondsPerUnit;
  const prefix = nanos % secondsPerUnit === 0n ? '' : 'حدود ';
  return prefix + decimal(rounded);
}

function splitDuration(nanos: bigint) {
  let rest = nanos;
  const parts: string[] = [];
  for (const [seconds, label] of [
    [week, 'هفته'],
    [day, 'روز'],
    [3600n, 'ساعت'],
    [60n, 'دقیقه'],
  ] as const) {
    const whole = rest / (seconds * scale);
    if (whole) {
      parts.push(`${whole.toLocaleString('fa-IR')} ${label}`);
    }
    rest %= seconds * scale;
  }
  if (rest || !parts.length) {
    parts.push(`${decimal(rest)} ثانیه`);
  }
  return parts.join(' و ');
}

export function convertDuration(
  input: string,
  from: DurationUnit,
  to: DurationUnit,
  basis: YearBasis,
) {
  const amount = parseAmount(input);
  if (amount === null) {
    return {
      ok: false,
      message: 'یک عدد نامنفی با حداکثر ۱۲ رقم صحیح و ۹ رقم اعشار وارد کنید. مثلاً ۱٫۵ یا ۱٬۰۰۰.',
    } as const;
  }
  const year = years[basis];
  const seconds = { week, day, year, month: year / 12n, hour: 3600n, minute: 60n, second: 1n };
  // Nanoseconds stay integral. Only the displayed quotient is rounded.
  const nanos = amount * seconds[from];
  const equivalents = {} as Record<DurationUnit, string>;
  for (const unit of durationUnits) {
    equivalents[unit] = `${quantity(nanos, seconds[unit])} ${unitNames[unit]}`;
  }
  return {
    ok: true,
    source: equivalents[from],
    answer: equivalents[to],
    breakdown: splitDuration(nanos),
    equivalents,
  } as const;
}
