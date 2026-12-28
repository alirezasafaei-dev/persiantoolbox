import {
  add,
  multiply,
  zero,
  percentOf,
  decimalString,
  readDecimal,
  exceeds,
  type Decimal,
} from './decimal';
import type {
  BusinessDocumentType,
  BusinessLineItem,
  BusinessDocumentTotals,
  BusinessDocumentDraft,
  BusinessNumber,
} from './types';
import { AUTO_DOCUMENT_NUMBER_PREFIX } from './schemas';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function displayNumber(value: Decimal): string {
  const [whole = '', fraction] = decimalString(value).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return toPersianDigits(fraction ? `${grouped}٫${fraction}` : grouped);
}

const invalid = 'مبلغ نامعتبر';
const currency = (value: Decimal) => `${displayNumber(value)} تومان`;

export function formatCurrency(amount: BusinessNumber): string {
  const value = readDecimal(amount);
  return value ? currency(value) : invalid;
}

// Preserve numeric draft fields for ordinary edits without changing a user's
// decimal point, grouped/translated digits or precision on the next render.
export function editedAmount(raw: string): BusinessNumber {
  const number = Number(raw);
  return Number.isFinite(number) &&
    number >= 0 &&
    number <= Number.MAX_SAFE_INTEGER &&
    String(number) === raw &&
    !raw.includes('e')
    ? number
    : raw;
}

function readPercent(input: BusinessNumber) {
  if (input === '') {
    return zero;
  }
  const rate = readDecimal(input);
  return rate && !exceeds(rate, 100) ? rate : null;
}

export function businessAmounts(
  items: BusinessLineItem[],
  discountPercent: BusinessNumber = 0,
  taxPercent: BusinessNumber = 0,
  type: BusinessDocumentType = 'invoice',
) {
  const errors: Record<string, string> = {};
  if (!items.length) {
    errors['items'] = 'حداقل یک ردیف کالا/خدمت الزامی است';
  }
  if (items.length > 1000) {
    errors['items'] = 'حداکثر ۱۰۰۰ ردیف در هر سند قابل ثبت است';
  }
  let subtotal = zero;
  let valid = !errors['items'];
  const lines = items.map((item, index) => {
    const row = toPersianDigits(index + 1);
    const quantity = readDecimal(item?.quantity);
    const price = readDecimal(item?.unitPrice);
    if (!item?.description?.trim()) {
      errors[`item-${index}-description`] = `شرح ردیف ${row} الزامی است`;
    }
    if (!quantity?.units) {
      errors[`item-${index}-quantity`] = `تعداد ردیف ${row} باید عدد معتبر بزرگ‌تر از صفر باشد`;
    }
    if (!price?.units) {
      errors[`item-${index}-unitPrice`] =
        `قیمت واحد ردیف ${row} باید عدد معتبر بزرگ‌تر از صفر باشد`;
    }

    const amount = quantity?.units && price?.units ? multiply(quantity, price) : null;
    if (amount) {
      subtotal = add(subtotal, amount);
      if (exceeds(subtotal) && valid) {
        errors[`item-${index}-unitPrice`] = 'جمع مبلغ سند خارج از محدوده مجاز است';
      }
    }
    const inRange = amount && !exceeds(amount);
    if (!inRange || exceeds(subtotal)) {
      valid = false;
    }
    return {
      item,
      quantity: quantity ? displayNumber(quantity) : invalid,
      unitPrice: price ? currency(price) : invalid,
      amount: inRange ? currency(amount) : invalid,
    };
  });

  const discount = readPercent(discountPercent);
  const tax = readPercent(taxPercent);
  if (!discount) {
    errors['discount-percent'] = 'درصد تخفیف باید بین صفر و ۱۰۰ باشد';
  }
  if (!tax) {
    errors['tax-percent'] = 'درصد مالیات باید بین صفر و ۱۰۰ باشد';
  }
  const discountAmount = percentOf(subtotal, discount ?? zero);
  const taxable = add(subtotal, { ...discountAmount, units: -discountAmount.units });
  const taxAmount = percentOf(taxable, tax ?? zero);
  const grandTotal = add(taxable, taxAmount);
  if (valid && discount && tax) {
    if (exceeds(grandTotal)) {
      errors['tax-percent'] = 'جمع مبلغ سند با مالیات خارج از محدوده مجاز است';
    } else if (type === 'receipt' && !grandTotal.units) {
      errors['discount-percent'] =
        'برای صدور رسید، مبلغ دریافت‌شده باید بیشتر از صفر باشد. تخفیف را کاهش دهید.';
    }
  }

  // This projection retains the existing numeric API. Only the exact values
  // above feed labels, comparisons, file generation and receipt eligibility.
  const totals: BusinessDocumentTotals = {
    subtotal: Number(decimalString(subtotal)),
    discountAmount: Number(decimalString(discountAmount)),
    taxAmount: Number(decimalString(taxAmount)),
    grandTotal: Number(decimalString(grandTotal)),
  };
  const summary: { key: keyof BusinessDocumentTotals; label: string; value: string }[] = [];
  if (valid && discount && tax && !errors['tax-percent'] && !errors['discount-percent']) {
    summary.push({ key: 'subtotal', label: 'جمع کل', value: currency(subtotal) });
    if (discountAmount.units) {
      summary.push({
        key: 'discountAmount',
        label: 'تخفیف',
        value: `-${currency(discountAmount)}`,
      });
    }
    if (taxAmount.units) {
      summary.push({ key: 'taxAmount', label: 'مالیات', value: currency(taxAmount) });
    }
    summary.push({
      key: 'grandTotal',
      label: type === 'receipt' ? 'مبلغ دریافت‌شده' : 'مبلغ قابل پرداخت',
      value: currency(grandTotal),
    });
  }
  return { lines, totals, summary, errors };
}

export function calculateTotals(
  items: BusinessLineItem[],
  discountPercent?: BusinessNumber,
  taxPercent?: BusinessNumber,
): BusinessDocumentTotals {
  return businessAmounts(items, discountPercent, taxPercent).totals;
}

export function checkedAmounts(draft: BusinessDocumentDraft, supplied: BusinessDocumentTotals) {
  const amounts = businessAmounts(
    draft.items,
    draft.discountPercent,
    draft.taxPercent,
    draft.documentType,
  );
  const error = Object.values(amounts.errors)[0];
  if (error) {
    throw new Error(error);
  }
  for (const field of ['subtotal', 'discountAmount', 'taxAmount', 'grandTotal'] as const) {
    if (supplied[field] !== amounts.totals[field]) {
      throw new Error('جمع مبلغ با اقلام سند هم‌خوانی ندارد. پیش‌نمایش را دوباره بررسی کنید.');
    }
  }
  return amounts;
}

function getNextDocumentNumber(type: BusinessDocumentType): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  const key = `pt_doc_counter_${type}`;
  try {
    const saved = localStorage.getItem(key) ?? '0';
    const current = Number(saved);
    const next =
      /^\d+$/.test(saved) && Number.isSafeInteger(current + 1) ? current + 1 : Date.now();
    localStorage.setItem(key, String(next));
    return next;
  } catch {
    return Date.now();
  }
}

export function generateDocumentNumber(type: BusinessDocumentType): string {
  const prefix = AUTO_DOCUMENT_NUMBER_PREFIX[type];
  const now = new Date();
  const year = toPersianDigits(String(now.getFullYear()));
  const seq = toPersianDigits(String(getNextDocumentNumber(type)));
  return `${prefix}-${year}-${seq}`;
}

export function toPersianDigits(num: number | string): string {
  const str = String(num);
  return str.replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatDate(date: Date): string {
  const y = toPersianDigits(String(date.getFullYear()));
  const m = toPersianDigits(String(date.getMonth() + 1).padStart(2, '0'));
  const d = toPersianDigits(String(date.getDate()).padStart(2, '0'));
  return `${y}/${m}/${d}`;
}

export function toJalali(date: Date): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
  }).format(date);
}

export function getDocumentTitle(type: BusinessDocumentType): string {
  const titles: Record<BusinessDocumentType, string> = {
    invoice: 'فاکتور فروش',
    proforma: 'پیش‌فاکتور',
    receipt: 'رسید دریافت وجه',
  };
  return titles[type];
}
