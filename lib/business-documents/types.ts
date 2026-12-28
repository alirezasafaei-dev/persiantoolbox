import { businessAmounts } from './calculations';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { isValidNationalId } from '@/shared/utils/validation/iran';

export type BusinessDocumentType = 'invoice' | 'proforma' | 'receipt';

export interface BusinessParty {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  nationalId?: string;
  registrationNo?: string;
  economicCode?: string;
}

export type BusinessNumber = number | string;

export interface BusinessLineItem {
  id: string;
  description: string;
  quantity: BusinessNumber;
  unitPrice: BusinessNumber;
  unit?: string;
}

export interface BusinessDocumentDraft {
  id: string;
  documentType: BusinessDocumentType;
  createdAt: string;
  updatedAt: string;
  seller: BusinessParty;
  buyer: BusinessParty;
  items: BusinessLineItem[];
  notes?: string;
  documentNumber?: string;
  documentDate?: string;
  validUntil?: string;
  paymentTerms?: string;
  deliveryTerms?: string;
  paymentMethod?: string;
  trackingNumber?: string;
  invoiceReference?: string;
  discountPercent?: BusinessNumber;
  taxPercent?: BusinessNumber;
  footer?: string;
  logoDataUrl?: string;
  templateId: string;
}

export interface BusinessDocumentTotals {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
}

export interface BusinessDocumentTemplate {
  id: BusinessDocumentType;
  title: string;
  description: string;
}

export interface BusinessFeatureGate {
  canExportPdf: boolean;
  canExportDocx: boolean;
  canUseLogo: boolean;
  canSaveDraft: boolean;
  maxDrafts: number;
  hasWatermark: boolean;
}

export interface BusinessProfile {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  nationalId?: string;
  registrationNo?: string;
  economicCode?: string;
  logoDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export const DISCLAIMER =
  'این ابزار صرفاً برای ساخت پیش‌نویس و خروجی قابل ویرایش اسناد کسب‌وکار بر اساس اطلاعات واردشده توسط کاربر است و جایگزین نرم‌افزار حسابداری، مشاوره مالیاتی، مشاوره حقوقی یا سند رسمی نیست. مسئولیت صحت اطلاعات، بررسی نهایی، چاپ، ارسال و استفاده از خروجی بر عهده کاربر است.';

export const PRIVACY_TEXT =
  'اطلاعات سند تا حد امکان در مرورگر شما پردازش می‌شود و برای ساخت خروجی نیازی به ارسال اطلاعات به سرور نیست.';

export const WATERMARK_TEXT = 'ساخته‌شده با PersianToolbox';

export function partyErrors(party: BusinessParty, role: string, prefix = role) {
  const errors: Record<string, string> = {};
  if (!party.name?.trim()) {
    errors[`${prefix}-name`] = `نام ${role} الزامی است`;
  }
  const nationalId = toEnglishDigits(party.nationalId?.trim() ?? '');
  if (nationalId && !/^\d{10}$/.test(nationalId)) {
    errors[`${prefix}-nationalId`] = `کد ملی ${role} باید ۱۰ رقمی باشد`;
  } else if (nationalId && !isValidNationalId(nationalId)) {
    errors[`${prefix}-nationalId`] = `کد ملی ${role} نامعتبر است`;
  }
  if (party.phone && !/^0\d{10}$/.test(toEnglishDigits(party.phone.trim()))) {
    errors[`${prefix}-phone`] = `شماره تلفن ${role} نامعتبر است`;
  }
  if (party.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(party.email)) {
    errors[`${prefix}-email`] = `ایمیل ${role} نامعتبر است`;
  }
  return errors;
}

export function validateParty(party: BusinessParty, role: string): string[] {
  return Object.values(partyErrors(party, role));
}

export function validateItems(
  items: BusinessLineItem[],
  discountPercent: BusinessNumber = 0,
  taxPercent: BusinessNumber = 0,
  type: BusinessDocumentType = 'invoice',
): string[] {
  return Object.values(businessAmounts(items, discountPercent, taxPercent, type).errors);
}
