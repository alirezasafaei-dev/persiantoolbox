import { toEnglishDigits } from '@/shared/utils/numbers';
import type { BusinessNumber } from './types';

// A coefficient and a power of ten preserve fractional tomans through both
// percentage operations. No currency rounding occurs at an intermediate step.
export type Decimal = { units: bigint; scale: number };
export const zero: Decimal = { units: 0n, scale: 0 };
const power = (n: number) => 10n ** BigInt(n);

export function exceeds(value: Decimal, limit = Number.MAX_SAFE_INTEGER): boolean {
  return value.units > BigInt(limit) * power(value.scale);
}

// Legacy drafts contain JS numbers. New drafts may also contain unfinished
// input. Never strip separators until we know they form valid groups.
export function readDecimal(input: BusinessNumber): Decimal | null {
  let raw: string;
  let exponent = 0;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0 || input > Number.MAX_SAFE_INTEGER) {
      return null;
    }
    const [digits = '', negativeExponent] = String(input).split('e-');
    raw = digits;
    exponent = Number(negativeExponent ?? 0);
  } else {
    // Limit bigint work even on pasted values and malformed device storage.
    if (typeof input !== 'string' || input.length > 128) {
      return null;
    }
    raw = toEnglishDigits(input.trim());
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) {
      return null;
    }
  }
  const [whole = '', fraction = ''] = raw.replaceAll(',', '').split('.');
  const decimal = { units: BigInt(whole + fraction), scale: fraction.length + exponent };
  return exceeds(decimal) ? null : decimal;
}

export function add(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return { units: a.units * power(scale - a.scale) + b.units * power(scale - b.scale), scale };
}

export function multiply(a: Decimal, b: Decimal): Decimal {
  return { units: a.units * b.units, scale: a.scale + b.scale };
}

export function percentOf(value: Decimal, percent: Decimal): Decimal {
  return multiply(value, { units: percent.units, scale: percent.scale + 2 });
}

export function decimalString({ units, scale }: Decimal): string {
  if (!units) {
    return '0';
  }
  if (!scale) {
    return String(units);
  }
  const digits = String(units).padStart(scale + 1, '0');
  return digits.slice(0, -scale) + `.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
}
