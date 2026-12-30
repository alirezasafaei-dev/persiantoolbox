import { toEnglishDigits } from '@/shared/utils/numbers';

export const retirementFields = {
  'current-age': 'سن فعلی',
  'retirement-age': 'سن هدف برای بازنشستگی',
  'current-salary': 'حقوق ماهانه مبنای حق بیمه (تومان)',
  'annual-increase': 'افزایش سالانه حقوق (درصد)',
  'contribution-rate': 'نرخ حق بیمه (درصد)',
  'insured-years': 'سابقه پرداخت حق بیمه (سال کامل)',
  'insured-months': 'ماه اضافه سابقه (۰ تا ۱۱)',
  'insured-average': 'میانگین ماهانه مزد مشمول بیمه در دو سال آخر پرداخت حق بیمه (تومان)',
} as const;
export type RetirementField = keyof typeof retirementFields;
export type RetirementForm = Record<RetirementField, string>;
export type RetirementResult = {
  monthlyContribution: number;
  totalContributions: number;
  finalSalary: number;
  years: number;
  monthlyPension: number | null;
  insuredMonths: number | null;
};

class InvalidValue extends Error {
  constructor(
    public field: RetirementField,
    message?: string,
  ) {
    super(message ?? `مقدار «${retirementFields[field]}» معتبر نیست.`);
  }
}

// Parse amounts as hundredths of a toman and percentages as basis points.
// Keep exact integer ratios until a final round to the nearest whole toman.
function decimal(form: RetirementForm, field: RetirementField, positive = false): bigint {
  const raw = toEnglishDigits(form[field]).trim();
  if (raw.length > 30 || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) {
    throw new InvalidValue(field);
  }
  const [whole = '0', fraction = ''] = raw.replaceAll(',', '').split('.');
  const amount = BigInt(whole + fraction.padEnd(2, '0'));
  if ((positive && amount === 0n) || amount > BigInt(Number.MAX_SAFE_INTEGER) * 100n) {
    throw new InvalidValue(field);
  }
  return amount;
}

function integer(form: RetirementForm, field: RetirementField, limit: number): number {
  const raw = toEnglishDigits(form[field]).trim();
  if (!/^\d{1,3}$/.test(raw) || Number(raw) > limit) {
    throw new InvalidValue(field);
  }
  return Number(raw);
}

function rounded(numerator: bigint, denominator: bigint): number {
  const amount = Number((numerator + denominator / 2n) / denominator);
  if (!Number.isSafeInteger(amount)) {
    throw new InvalidValue(
      'current-salary',
      'نتیجه از محدودهٔ محاسبه دقیق بزرگ‌تر است. مبلغ، رشد و طول دوره را بررسی کنید.',
    );
  }
  return amount;
}

function estimate(form: RetirementForm): RetirementResult {
  const current = integer(form, 'current-age', 120);
  const target = integer(form, 'retirement-age', 120);
  if (!current) {
    throw new InvalidValue('current-age');
  }
  if (target <= current) {
    throw new InvalidValue('retirement-age', 'سن هدف باید از سن فعلی بیشتر باشد.');
  }
  const years = target - current;
  const monthly = decimal(form, 'current-salary', true);
  const growth = decimal(form, 'annual-increase');
  const rate = decimal(form, 'contribution-rate');
  const scale = 10000n;
  if (rate > scale) {
    throw new InvalidValue('contribution-rate', 'نرخ حق بیمه را بین صفر و صد درصد وارد کنید.');
  }

  // Year one uses the entered wage, with growth at each following anniversary.
  let wage = monthly;
  let wageSum = monthly;
  let denominator = 100n;
  for (let year = 1; year < years; year++) {
    wage *= scale + growth;
    denominator *= scale;
    wageSum = wageSum * scale + wage;
    if (wage > BigInt(Number.MAX_SAFE_INTEGER) * denominator) {
      throw new InvalidValue(
        'annual-increase',
        'رشد حقوق در این دوره از محدودهٔ محاسبه دقیق بیشتر است.',
      );
    }
  }

  let monthlyPension = null;
  let insuredMonths = null;
  const months = integer(form, 'insured-months', 11);
  if (form['insured-years'].trim() || months || form['insured-average'].trim()) {
    insuredMonths = integer(form, 'insured-years', 120) * 12 + months;
    if (!insuredMonths) {
      throw new InvalidValue(
        'insured-years',
        'برای مستمری، سابقه پرداخت حق بیمه باید بیشتر از صفر باشد.',
      );
    }
    const average = decimal(form, 'insured-average', true);
    // Social Security circular 1000/97/13196, sections 3.1–3.2. Only the
    // Article 77 base, before eligibility, floors, adjustments and exceptions.
    monthlyPension = rounded(average * BigInt(Math.min(insuredMonths, 35 * 12)), 100n * 30n * 12n);
  }
  return {
    years,
    monthlyContribution: rounded(monthly * rate, 100n * scale),
    totalContributions: rounded(wageSum * 12n * rate, denominator * scale),
    finalSalary: rounded(wage, denominator),
    monthlyPension,
    insuredMonths,
  };
}

export function estimateRetirement(form: RetirementForm) {
  try {
    return { ok: true as const, result: estimate(form) };
  } catch (error) {
    if (error instanceof InvalidValue) {
      return { ok: false as const, field: error.field, message: error.message };
    }
    throw error;
  }
}
