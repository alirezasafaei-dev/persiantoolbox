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

export const registrationLabel = 'شماره ثبت (اعلامی، بدون استعلام)';
export const economicLabel = 'کد اقتصادی (اعلامی، بدون استعلام)';

export const partyFields = [
  ['nationalId', 'کد ملی'],
  ['registrationNo', registrationLabel],
  ['economicCode', economicLabel],
  ['phone', 'تلفن'],
  ['email', 'ایمیل'],
  ['address', 'آدرس'],
] as const;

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

export function documentSettingsErrors(draft: BusinessDocumentDraft) {
  const errors: Record<string, string> = {};
  if (!draft.documentNumber?.trim()) {
    errors['doc-number'] = 'شماره سند الزامی است';
  }
  const start = civilDay(draft.documentDate ?? '');
  if (!start) {
    errors['doc-date'] = 'تاریخ سند را به‌درستی وارد کنید';
  }
  if (draft.documentType === 'proforma' && draft.validUntil) {
    const end = civilDay(draft.validUntil);
    if (!end || (start && end.order < start.order)) {
      errors['doc-validUntil'] = 'پایان اعتبار پیش‌فاکتور نباید قبل از تاریخ سند باشد';
    }
  }
  return errors;
}

export function validateDocumentSettings(draft: BusinessDocumentDraft): string[] {
  return Object.values(documentSettingsErrors(draft));
}

export function embeddedLogo(value: string | undefined) {
  return value &&
    value.length <= 2800000 &&
    /^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)
    ? value
    : undefined;
}
