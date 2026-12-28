import { toEnglishDigits } from '@/shared/utils/numbers';

// Never turn a sign, repeated separator or foreign letter into a valid identifier.
const stripSeparators = (value: string) => {
  const clean = value.trim();
  return /^-|-$|[\s-]{2}/.test(clean) ? clean : clean.replace(/[\s-]/g, '');
};

export function normalizeIranianMobile(input: string): string | null {
  const match = /^(?:(?:\+|00)?98[\s-]?|0)?(9\d{2})[\s-]?(\d{3})[\s-]?(\d{4})$/.exec(
    toEnglishDigits(input).trim(),
  );
  return match ? `0${match.slice(1).join('')}` : null;
}

export function isValidIranianMobile(input: string): boolean {
  return normalizeIranianMobile(input) !== null;
}

export function isValidNationalId(input: string): boolean {
  const normalized = stripSeparators(toEnglishDigits(input));
  if (!/^\d{10}$/.test(normalized)) {
    return false;
  }
  if (/^(\d)\1{9}$/.test(normalized)) {
    return false;
  }
  const digits = normalized.split('').map((d) => Number(d));
  const check = digits[9] as number;
  const sum = digits.slice(0, 9).reduce((acc, digit, index) => acc + digit * (10 - index), 0);
  const remainder = sum % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  return check === expected;
}

export function isValidCardNumber(input: string): boolean {
  const normalized = stripSeparators(toEnglishDigits(input));
  if (!/^\d{16}$/.test(normalized) || /^0+$/.test(normalized)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    let digit = Number(normalized[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function isValidIranianSheba(input: string): boolean {
  if (!/^ir/i.test(input.trim())) {
    return false;
  }
  const normalized = stripSeparators(toEnglishDigits(input)).toUpperCase();
  if (!/^IR\d{24}$/.test(normalized)) {
    return false;
  }
  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  let expanded = '';
  for (const ch of rearranged) {
    if (/[A-Z]/.test(ch)) {
      expanded += (ch.charCodeAt(0) - 55).toString();
    } else {
      expanded += ch;
    }
  }
  let remainder = 0;
  for (let i = 0; i < expanded.length; i += 1) {
    const digit = Number(expanded[i]);
    remainder = (remainder * 10 + digit) % 97;
  }
  return remainder === 1;
}

export function normalizeIranianPostalCode(input: string): string | null {
  const value = toEnglishDigits(input).trim();
  if (!/^\d{5}[\s-]?\d{5}$/.test(value)) {
    return null;
  }
  const code = stripSeparators(value);
  return /^(\d)\1{9}$/.test(code) ? null : code;
}

export function isValidIranianPostalCode(input: string): boolean {
  return normalizeIranianPostalCode(input) !== null;
}

const plateLetters = new Set([
  'الف',
  'ب',
  'پ',
  'ت',
  'ث',
  'ج',
  'د',
  'ز',
  'س',
  'ص',
  'ط',
  'ع',
  'ف',
  'ق',
  'ک',
  'گ',
  'ل',
  'م',
  'ن',
  'و',
  'ه',
  'ی',
]);

export function isValidIranianPlate(input: string): boolean {
  const normalized = stripSeparators(toEnglishDigits(input));
  const match = /^(\d{2})(الف|[^\d])(\d{3})(?:ایران|IR)?(\d{2})$/i.exec(normalized);
  if (!match) {
    return false;
  }
  const [, serial, letter, digits, region] = match;
  return serial !== '00' && digits !== '000' && region !== '00' && plateLetters.has(letter ?? '');
}
