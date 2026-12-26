import { checkAmount, checkDate } from '@/lib/contract-tools/standalone-validation';
import { contractNationalId } from '@/lib/contract-tools/field-values';

export type CertificateTemplateId = 'formal' | 'modern' | 'bilingual';

export interface WorkCertificateData {
  employeeName: string;
  nationalId?: string;
  position: string;
  department?: string;
  employerName: string;
  employerRegistrationNo?: string;
  startDate: string;
  endDate?: string;
  isCurrent: boolean;
  salary?: string;
  reasonForLeaving?: string;
  description?: string;
  issuerName: string;
  issuerPosition: string;
  certificateDate: string;
  templateId: CertificateTemplateId;
  logoDataUrl?: string;
  signatureDataUrl?: string;
}

export interface WorkCertificateTemplate {
  id: CertificateTemplateId;
  title: string;
  description: string;
  isRtl: boolean;
}

export interface WorkCertificateFeatureGate {
  canExportPdf: boolean;
  canExportDocx: boolean;
  canUseLogo: boolean;
  canUseSignature: boolean;
  canSaveDraft: boolean;
  maxDrafts: number;
  hasWatermark: boolean;
  availableTemplates: CertificateTemplateId[];
}

export const DISCLAIMER =
  'این ابزار صرفاً برای ساخت پیش‌نویس گواهی سابقه کار بر اساس اطلاعات واردشده توسط کاربر است و جایگزین گواهی رسمی سازمان اداری و استخدامی کشور، اداره کار، یا مراجع قانونی نیست. مسئولیت صحت اطلاعات، تأیید نهایی و استفاده از خروجی بر عهده کاربر است.';

export const PRIVACY_TEXT =
  'اطلاعات گواهی در مرورگر شما پردازش می‌شود و برای ساخت خروجی نیازی به ارسال اطلاعات به سرور نیست.';

export const WATERMARK_TEXT = 'پیش‌نویس — ساخته‌شده با PersianToolbox';

export function validateCertificate(data: WorkCertificateData): string[] {
  const errors: string[] = [];
  if (!data.employeeName.trim()) {
    errors.push('نام کارمند الزامی است');
  }
  if (!data.position.trim()) {
    errors.push('سمت شغلی الزامی است');
  }
  if (!data.employerName.trim()) {
    errors.push('نام کارفرما / شرکت الزامی است');
  }
  if (!data.startDate.trim()) {
    errors.push('تاریخ شروع الزامی است');
  }
  if (!data.issuerName.trim()) {
    errors.push('نام صادرکننده الزامی است');
  }
  if (!data.issuerPosition.trim()) {
    errors.push('سمت صادرکننده الزامی است');
  }
  if (!data.certificateDate.trim()) {
    errors.push('تاریخ صدور گواهی الزامی است');
  }
  if (data.nationalId?.trim() && !contractNationalId(data.nationalId)) {
    errors.push('کد ملی کارمند معتبر نیست');
  }
  checkAmount(errors, 'آخرین حقوق', data.salary ?? '');
  const start = checkDate(errors, 'تاریخ شروع', data.startDate);
  const issued = checkDate(errors, 'تاریخ صدور گواهی', data.certificateDate);
  const end = data.isCurrent ? null : checkDate(errors, 'تاریخ پایان', data.endDate ?? '');
  if (!data.isCurrent && !data.endDate?.trim()) {
    errors.push('تاریخ پایان کار الزامی است');
  }
  if (start !== null && issued !== null && issued < start) {
    errors.push('تاریخ صدور نباید قبل از شروع کار باشد');
  }
  if (start !== null && end !== null && end < start) {
    errors.push('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد');
  }
  if (end !== null && issued !== null && issued < end) {
    errors.push('تاریخ صدور نباید قبل از پایان کار باشد');
  }
  return errors;
}
