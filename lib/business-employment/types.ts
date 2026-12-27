import { checkAmount, checkDate } from '@/lib/contract-tools/standalone-validation';
import {
  contractNationalId,
  contractNumber,
  contractPhone,
} from '@/lib/contract-tools/field-values';
import { toEnglishDigits } from '@/shared/utils/numbers';

export type EmploymentTemplateId = 'standard' | 'comprehensive';

export type ContractType = 'permanent' | 'fixed-term' | 'part-time' | 'probationary';

export interface EmploymentData {
  employerName: string;
  employerNationalId: string;
  employerPhone: string;
  employerAddress: string;
  employerEconomicCode?: string;
  employeeName: string;
  employeeNationalId: string;
  employeePhone: string;
  employeeAddress: string;
  employeeFatherName?: string;
  employeeBirthDate?: string;
  jobTitle: string;
  department?: string;
  workplace: string;
  startDate: string;
  endDate?: string;
  contractType: ContractType;
  probationaryPeriod?: string;
  baseSalary: string;
  housingAllowance?: string;
  foodAllowance?: string;
  transportation?: string;
  overtimeRate?: string;
  bonus?: string;
  insuranceType: string;
  dailyWorkingHours: string;
  weeklyDaysOff: string;
  annualLeave: string;
  sickLeave?: string;
  templateId: EmploymentTemplateId;
  additionalClauses: string[];
  description?: string;
  employerSignature?: string;
  employeeSignature?: string;
}

export interface EmploymentTemplate {
  id: EmploymentTemplateId;
  title: string;
  description: string;
}

export interface EmploymentFeatureGate {
  canExportPdf: boolean;
  canExportDocx: boolean;
  canSaveDraft: boolean;
  maxDrafts: number;
  hasWatermark: boolean;
  availableTemplates: EmploymentTemplateId[];
  canAddCustomClauses: boolean;
  canUseSignature: boolean;
}

export const DISCLAIMER =
  'این ابزار صرفاً برای ساخت پیش‌نویس قرارداد کار بر اساس اطلاعات واردشده توسط کاربر است و جایگزین قرارداد رسمی وزارت کار، تأمین اجتماعی، یا مراجع قانونی نیست. مسئولیت صحت اطلاعات، ثبت رسمی در سامانه وزارت کار و امور اجتماعی، امضا، و آثار حقوقی استفاده از این قرارداد بر عهده کاربران است.';

export const PRIVACY_TEXT =
  'اطلاعات قرارداد در مرورگر شما پردازش می‌شود و برای ساخت خروجی نیازی به ارسال اطلاعات به سرور نیست.';

export const WATERMARK_TEXT = 'پیش‌نویس — ساخته‌شده با PersianToolbox';

function weeklyRest(value: string) {
  const raw = toEnglishDigits(value.trim());
  const count = contractNumber(raw.replace(/\s*روز$/, ''));
  if (count !== null) {
    return count <= 7;
  }
  const names = raw.split(/\s+و\s+|[،,]/).map((day) => day.replace(/[\s‌]/g, ''));
  const weekdays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سهشنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  return new Set(names).size === names.length && names.every((day) => weekdays.includes(day));
}

// Older drafts also allow written terms such as «بر اساس عملکرد سالانه».
// A term that contains a number must be a complete amount or rate.
function validPayTerm(value: string, rate: boolean) {
  const raw = toEnglishDigits(value.trim());
  if (!raw) {
    return true;
  }
  if (!/\d/.test(raw)) {
    return /\p{L}/u.test(raw) && !/[−+-]/.test(raw);
  }
  const number = raw.replace(/\s*(?:تومان|ریال|درصد|٪|%|برابر)$/, '');
  return contractNumber(number, rate || /(?:درصد|٪|%|برابر)$/.test(raw)) !== null;
}

export function validateEmployment(data: EmploymentData): string[] {
  const errors: string[] = [];
  if (!data.employerName.trim()) {
    errors.push('نام کارفرما الزامی است');
  }
  if (!data.employerNationalId.trim()) {
    errors.push('کد ملی / شماره ثبت کارفرما الزامی است');
  }
  if (!data.employerPhone.trim()) {
    errors.push('تلفن کارفرما الزامی است');
  }
  if (!data.employerAddress.trim()) {
    errors.push('آدرس کارفرما الزامی است');
  }
  if (!data.employeeAddress.trim()) {
    errors.push('آدرس کارمند الزامی است');
  }
  if (!data.employeeName.trim()) {
    errors.push('نام کارمند الزامی است');
  }
  if (!data.employeeNationalId.trim()) {
    errors.push('کد ملی کارمند الزامی است');
  }
  if (!data.employeePhone.trim()) {
    errors.push('تلفن کارمند الزامی است');
  }
  if (!data.jobTitle.trim()) {
    errors.push('عنوان شغلی الزامی است');
  }
  if (!data.workplace.trim()) {
    errors.push('محل کار الزامی است');
  }
  if (!data.startDate.trim()) {
    errors.push('تاریخ شروع کار الزامی است');
  }
  if (!data.baseSalary.trim()) {
    errors.push('حقوق پایه الزامی است');
  }
  if (!data.insuranceType.trim()) {
    errors.push('نوع بیمه الزامی است');
  }
  if (!data.dailyWorkingHours.trim()) {
    errors.push('ساعت کار روزانه الزامی است');
  }
  if (!data.weeklyDaysOff.trim()) {
    errors.push('روزهای تعطیل هفتگی الزامی است');
  } else if (!weeklyRest(data.weeklyDaysOff)) {
    errors.push('روزهای تعطیل هفتگی باید عدد صحیح از ۰ تا ۷ یا نام روزها بدون تکرار باشد');
  }
  if (!validPayTerm(data.bonus ?? '', false)) {
    errors.push('پاداش را به صورت مبلغ غیرمنفی یا شرایط پرداخت به حروف وارد کنید');
  }
  if (!validPayTerm(data.overtimeRate ?? '', true)) {
    errors.push('نرخ اضافه کار را به صورت عدد غیرمنفی یا شرایط پرداخت به حروف وارد کنید');
  }
  if (!data.annualLeave.trim()) {
    errors.push('مرخصی سالانه الزامی است');
  }
  const employerId = toEnglishDigits(data.employerNationalId.trim());
  if (employerId && !contractNationalId(employerId) && !/^(?:\d{1,9}|\d{11})$/.test(employerId)) {
    errors.push('کد ملی شخص یا شماره ثبت کارفرما معتبر نیست');
  }
  if (data.employeeNationalId.trim() && !contractNationalId(data.employeeNationalId)) {
    errors.push('کد ملی کارمند معتبر نیست');
  }
  if (data.employerPhone.trim() && !contractPhone(data.employerPhone)) {
    errors.push('تلفن کارفرما معتبر نیست');
  }
  if (data.employeePhone.trim() && !contractPhone(data.employeePhone)) {
    errors.push('تلفن کارمند معتبر نیست');
  }
  checkAmount(errors, 'حقوق پایه', data.baseSalary, { positive: true });
  for (const [label, raw] of [
    ['حق مسکن', data.housingAllowance],
    ['بن خواربار', data.foodAllowance],
    ['هزینه رفت‌وآمد', data.transportation],
    ['مرخصی سالانه', data.annualLeave],
    ['مرخصی استعلاجی', data.sickLeave],
  ] as const) {
    const isLeave = label.startsWith('مرخصی');
    const value = (raw ?? '').trim();
    const numeric = isLeave ? value.replace(/\s*روز$/, '') : value;
    if (value && !numeric) {
      errors.push(`${label} باید شامل تعداد روز باشد`);
    }
    const days = checkAmount(errors, label, numeric, { decimal: isLeave });
    if (isLeave && days !== null && days > 366) {
      errors.push(`${label} نمی‌تواند بیشتر از ۳۶۶ روز باشد`);
    }
  }
  const enteredHours = data.dailyWorkingHours.trim().replace(/\s*ساعت$/, '');
  if (data.dailyWorkingHours.trim() && !enteredHours) {
    errors.push('تعداد ساعت کار روزانه را وارد کنید');
  }
  const hours = checkAmount(errors, 'ساعت کار روزانه', enteredHours, {
    positive: true,
    decimal: true,
  });
  if (hours !== null && hours > 24) {
    errors.push('ساعت کار روزانه نمی‌تواند بیشتر از ۲۴ باشد');
  }
  const start = checkDate(errors, 'تاریخ شروع کار', data.startDate);
  const end = checkDate(errors, 'تاریخ پایان کار', data.endDate ?? '');
  const birth = checkDate(errors, 'تاریخ تولد', data.employeeBirthDate ?? '');
  if (data.contractType === 'fixed-term' && !data.endDate?.trim()) {
    errors.push('تاریخ پایان برای قرارداد مدت‌معین الزامی است');
  }
  if (data.contractType === 'permanent' && data.endDate?.trim()) {
    errors.push('برای قرارداد دائم تاریخ پایان وارد نکنید');
  }
  if (start !== null && end !== null && end < start) {
    errors.push('تاریخ پایان نمی‌تواند قبل از شروع کار باشد');
  }
  if (birth !== null && start !== null && birth >= start) {
    errors.push('تاریخ تولد باید قبل از شروع کار باشد');
  }
  if (data.contractType === 'probationary' && !data.probationaryPeriod?.trim()) {
    errors.push('مدت دوره آزمایشی به روز الزامی است');
  }
  const daysOfTrial = (data.probationaryPeriod ?? '').trim().replace(/\s*روز$/, '');
  if (data.probationaryPeriod?.trim() && !daysOfTrial) {
    errors.push('تعداد روزهای آزمایشی را وارد کنید');
  }
  checkAmount(errors, 'مدت آزمایش (روز)', daysOfTrial, { positive: true });
  return errors;
}

export function getDefaultBenefits(): string[] {
  return ['بیمه تأمین اجتماعی', 'پرداخت اضافه کار', 'مرخصی استعلاجی', 'عیدی و پاداش'];
}
