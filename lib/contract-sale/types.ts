import { civilDay } from '@/lib/contract-tools/civil-date';
import { contractNationalId } from '@/lib/contract-tools/field-values';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { checkAmount, checkDate, checkParty } from '@/lib/contract-tools/standalone-validation';

export type SaleTemplateId = 'standard' | 'detailed' | 'apartment';

export interface SaleAgreementData {
  sellerName: string;
  sellerNationalId: string;
  sellerPhone: string;
  sellerAddress: string;
  buyerName: string;
  buyerNationalId: string;
  buyerPhone: string;
  buyerAddress: string;
  propertyAddress: string;
  propertyParcelId?: string;
  propertyArea: string;
  propertyDeedNo?: string;
  propertyRegistryNo?: string;
  salePrice: string;
  depositAmount: string;
  paymentMethod: string;
  deliveryDate: string;
  contractDate: string;
  possessionDate: string;
  templateId: SaleTemplateId;
  additionalClauses: string[];
  description?: string;
  signatureSeller?: string;
  signatureBuyer?: string;
}

export interface SaleTemplate {
  id: SaleTemplateId;
  title: string;
  description: string;
}

export interface SaleFeatureGate {
  canExportPdf: boolean;
  canExportDocx: boolean;
  canSaveDraft: boolean;
  maxDrafts: number;
  hasWatermark: boolean;
  availableTemplates: SaleTemplateId[];
  canAddCustomClauses: boolean;
  canUseSignature: boolean;
}

export const DISCLAIMER =
  'این ابزار صرفاً برای ساخت پیش‌نویس مبایعه‌نامه بر اساس اطلاعات واردشده توسط کاربر است و جایگزین مشاوره حقوقی، وکالت، خدمات مشاور املاک، داوری، ثبت رسمی یا سند رسمی نیست. مسئولیت صحت اطلاعات، بررسی نهایی، امضا، ثبت و آثار حقوقی استفاده از این قرارداد بر عهده کاربران است.';

export const PRIVACY_TEXT =
  'اطلاعات قرارداد در مرورگر شما پردازش می‌شود و برای ساخت خروجی نیازی به ارسال اطلاعات به سرور نیست.';

export const WATERMARK_TEXT = 'پیش‌نویس — ساخته‌شده با PersianToolbox';

export function saleWarnings(data: SaleAgreementData) {
  const warnings: string[] = [];
  if (
    contractNationalId(data.sellerNationalId) &&
    toEnglishDigits(data.sellerNationalId.trim()) === toEnglishDigits(data.buyerNationalId.trim())
  ) {
    warnings.push(
      'کد ملی فروشنده و خریدار یکسان است. مشخصات طرفین و در صورت وجود نمایندگی، سمت و مدارک آن را بررسی کنید.',
    );
  }
  const possession = civilDay(data.possessionDate);
  const delivery = civilDay(data.deliveryDate);
  if (possession && delivery && possession.order < delivery.order) {
    warnings.push(
      'تاریخ تصرف پیش از تاریخ تحویل است. ترتیب تاریخ‌ها را با توافق طرفین تطبیق دهید.',
    );
  }
  return warnings;
}

export function validateSaleAgreement(data: SaleAgreementData): string[] {
  const errors: string[] = [];
  if (!data.sellerName.trim()) {
    errors.push('نام فروشنده الزامی است');
  }
  if (!data.sellerNationalId.trim()) {
    errors.push('کد ملی فروشنده الزامی است');
  }
  if (!data.sellerPhone.trim()) {
    errors.push('تلفن فروشنده الزامی است');
  }
  if (!data.buyerName.trim()) {
    errors.push('نام خریدار الزامی است');
  }
  if (!data.buyerNationalId.trim()) {
    errors.push('کد ملی خریدار الزامی است');
  }
  if (!data.buyerPhone.trim()) {
    errors.push('تلفن خریدار الزامی است');
  }
  if (!data.propertyAddress.trim()) {
    errors.push('آدرس ملک الزامی است');
  }
  if (!data.propertyArea.trim()) {
    errors.push('متراژ ملک الزامی است');
  }
  if (!data.salePrice.trim()) {
    errors.push('قیمت فروش الزامی است');
  }
  if (!data.depositAmount.trim()) {
    errors.push('مبلغ بیعانه الزامی است');
  }
  if (!data.paymentMethod.trim()) {
    errors.push('روش پرداخت الزامی است');
  }
  if (!data.deliveryDate.trim()) {
    errors.push('تاریخ تحویل الزامی است');
  }
  if (!data.contractDate.trim()) {
    errors.push('تاریخ قرارداد الزامی است');
  }
  if (!data.possessionDate.trim()) {
    errors.push('تاریخ تصرف الزامی است');
  }
  checkParty(errors, 'فروشنده', data.sellerNationalId, data.sellerPhone, data.sellerAddress);
  checkParty(errors, 'خریدار', data.buyerNationalId, data.buyerPhone, data.buyerAddress);
  checkAmount(errors, 'متراژ ملک', data.propertyArea, { positive: true, decimal: true });
  const price = checkAmount(errors, 'قیمت فروش', data.salePrice, { positive: true });
  const deposit = checkAmount(errors, 'مبلغ بیعانه', data.depositAmount);
  if (deposit !== null && price !== null && deposit > price) {
    errors.push('بیعانه نمی‌تواند از قیمت فروش بیشتر باشد');
  }
  const signed = checkDate(errors, 'تاریخ قرارداد', data.contractDate);
  const delivery = checkDate(errors, 'تاریخ تحویل', data.deliveryDate);
  const possession = checkDate(errors, 'تاریخ تصرف', data.possessionDate);
  if (signed !== null && delivery !== null && delivery < signed) {
    errors.push('تاریخ تحویل نباید قبل از تاریخ قرارداد باشد');
  }
  if (signed !== null && possession !== null && possession < signed) {
    errors.push('تاریخ تصرف نباید قبل از تاریخ قرارداد باشد');
  }
  return errors;
}
