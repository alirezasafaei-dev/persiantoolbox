import type { BusinessDocumentDraft, BusinessDocumentType } from './types';
import { toPersianDigits } from './calculations';
import { civilDay } from '@/lib/contract-tools/civil-date';

const proforma = [
  ['validUntil', 'پایان اعتبار پیش‌فاکتور'],
  ['paymentTerms', 'شرایط پرداخت'],
  ['deliveryTerms', 'شرایط تحویل'],
] as const;
const receipt = [
  ['paymentMethod', 'روش پرداخت'],
  ['trackingNumber', 'شماره پیگیری'],
  ['invoiceReference', 'شماره فاکتور مرتبط'],
] as const;

export function extraFields(type: BusinessDocumentType) {
  if (type === 'proforma') {
    return proforma;
  }
  return type === 'receipt' ? receipt : [];
}

export function additionalDetails(draft: BusinessDocumentDraft) {
  return extraFields(draft.documentType).flatMap(([key, label]) => {
    const value = draft[key]?.trim();
    if (!value) {
      return [];
    }
    return [{ label, value: key === 'validUntil' ? displayDate(value) : value }];
  });
}

export function totalLabel(type: BusinessDocumentType) {
  return type === 'receipt' ? 'مبلغ دریافت‌شده' : 'مبلغ قابل پرداخت';
}

export function displayDate(value?: string) {
  const date = civilDay(value ?? '');
  return date
    ? toPersianDigits(
        [date.year, String(date.month).padStart(2, '0'), String(date.day).padStart(2, '0')].join(
          '/',
        ),
      )
    : '';
}

export function validateDocumentSettings(draft: BusinessDocumentDraft): string[] {
  const errors: string[] = [];
  if (!draft.documentNumber?.trim()) {
    errors.push('شماره سند الزامی است');
  }
  const start = civilDay(draft.documentDate ?? '');
  if (!start) {
    errors.push('تاریخ سند را به‌درستی وارد کنید');
  }
  if (draft.documentType === 'proforma' && draft.validUntil) {
    const end = civilDay(draft.validUntil);
    if (!end || (start && end.order < start.order)) {
      errors.push('پایان اعتبار پیش‌فاکتور نباید قبل از تاریخ سند باشد');
    }
  }
  return errors;
}

export function embeddedLogo(value: string | undefined) {
  return value &&
    value.length <= 2800000 &&
    /^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)
    ? value
    : undefined;
}
