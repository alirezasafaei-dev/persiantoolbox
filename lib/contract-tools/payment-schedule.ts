import { toEnglishDigits } from '@/shared/utils/numbers';
import { toPersianDigits } from './civil-date';
import { contractDate, contractNumber, paymentBalance } from './field-values';

export type Installment = { milestone: string; amount: string };
export type Schedule = { version: 1; rows: Installment[]; balanceDue: string };

export function readSchedule(value = ''): Schedule | null {
  if (!value) {
    return { version: 1, rows: [], balanceDue: '' };
  }
  try {
    const data: unknown = JSON.parse(value);
    if (
      !data ||
      typeof data !== 'object' ||
      !('version' in data) ||
      data.version !== 1 ||
      !('balanceDue' in data) ||
      typeof data.balanceDue !== 'string' ||
      !('rows' in data) ||
      !Array.isArray(data.rows) ||
      !data.rows.every(
        (row: unknown) =>
          row &&
          typeof row === 'object' &&
          'milestone' in row &&
          typeof row.milestone === 'string' &&
          'amount' in row &&
          typeof row.amount === 'string',
      )
    ) {
      return null;
    }
    return { version: 1, rows: data.rows, balanceDue: data.balanceDue };
  } catch {
    // Older drafts contain free text. Never infer amounts or percentages from it.
    return null;
  }
}

function validMilestone(value: string) {
  const title = toEnglishDigits(value.trim());
  // Dates and numbered milestones are allowed. A second schedule or a
  // percentage in a free-form label would create conflicting payment terms.
  const event = title.replace(/\b\d{4}([/-])\d{1,2}\1\d{1,2}\b/g, (date) =>
    contractDate(date) === null ? date : 'تاریخ',
  );
  return (
    /\p{L}/u.test(event) &&
    !/[\r\n%٪]|در[\s‌]*صد|تومان|ریال|پیش[\s‌-]*پرداخت|\d{5}|\d\s*[/+,.،-]\s*\d/u.test(event)
  );
}

function share(amount: number, total: number) {
  // Format the share only. Do not recover a monetary amount from the rounded percentage.
  const numerator = BigInt(amount) * BigInt(10000);
  const denominator = BigInt(total);
  const hundredths = Number((numerator + denominator / BigInt(2)) / denominator);
  if (amount > 0 && hundredths === 0) {
    return 'کمتر از ۰٫۰۱٪';
  }
  if (amount < total && hundredths === 10000) {
    return 'بیش از ۹۹٫۹۹٪';
  }
  const prefix = numerator % denominator ? 'حدود ' : '';
  return `${prefix}${toPersianDigits(hundredths / 100)}٪`;
}

type Result = { error: string; lines: string[]; remaining: number | null };
const failure = (error: string, remaining: number | null = null): Result => ({
  error,
  lines: [],
  remaining,
});

export function reconcileSchedule(values: Record<string, string>): Result {
  const balance = paymentBalance(values['contractAmount'] ?? '', values['advancePayment'] ?? '');
  if (!balance) {
    return failure('ابتدا مبلغ قرارداد و پیش‌پرداخت را بررسی کنید.');
  }
  const schedule = readSchedule(values['paymentStructure']);
  if (!schedule) {
    return failure(
      'برنامه پرداخت قبلی به بازبینی نیاز دارد. مبلغ هر قسط و موعد مانده را وارد کنید.',
    );
  }
  const { total, paid } = balance;
  let remaining = balance.remaining;
  const lines: string[] = [];
  function record(label: string, amount: number) {
    lines.push(
      `${label}: ${toPersianDigits(amount)} تومان (${share(amount, total)}) — مانده ${toPersianDigits(remaining)} تومان`,
    );
  }
  if (paid) {
    record('پیش‌پرداخت', paid);
  }
  for (const [index, row] of schedule.rows.entries()) {
    const amount = contractNumber(row.amount);
    const label = `قسط ${toPersianDigits(index + 1)}`;
    if (amount === null || amount === 0) {
      return failure(`مبلغ ${label} باید عدد صحیح مثبت به تومان باشد.`);
    }
    if (amount > remaining) {
      return failure('مجموع اقساط و پیش‌پرداخت بیشتر از مبلغ قرارداد است.');
    }
    if (!validMilestone(row.milestone)) {
      return failure(`مرحله ${label} را بدون درصد یا مبلغ بنویسید.`);
    }
    remaining -= amount;
    record(`${label} — ${row.milestone.trim()}`, amount);
  }
  const closing = schedule.balanceDue.trim();
  if (remaining === 0 && closing) {
    return failure('مانده صفر است. موعد پرداخت مانده را پاک کنید یا مبالغ را بازبینی کنید.', 0);
  }
  const closingAmount = remaining;
  if (closingAmount > 0) {
    if (!validMilestone(closing)) {
      return failure('موعد پرداخت مانده را بدون درصد یا مبلغ بنویسید.', closingAmount);
    }
    remaining = 0;
    record(`تسویه — ${closing}`, closingAmount);
  }
  return { error: '', lines, remaining: closingAmount };
}
