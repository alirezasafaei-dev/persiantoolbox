import { reconcileSchedule } from './payment-schedule';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { isValidIranianPostalCode } from '@/shared/utils/validation/iran';
import { contractDate, contractNationalId, contractNumber, contractPhone } from './field-values';

export const DISCLAIMER =
  'این ابزار صرفاً بر اساس اطلاعات واردشده توسط کاربر، پیش‌نویس قرارداد تولید می‌کند و جایگزین مشاوره حقوقی، وکالت، خدمات مشاور املاک، داوری یا ثبت رسمی نیست. مسئولیت صحت اطلاعات، بررسی نهایی، امضا، چاپ، ثبت، توافق طرفین و آثار حقوقی استفاده از قرارداد بر عهده کاربران است.';

export const DRAFT_WATERMARK = 'پیش‌نویس / غیرنهایی';

export type ContractTemplateId =
  | 'rental-lease'
  | 'construction-contractor'
  | 'service'
  | 'nda'
  | 'receipt';

export type PricingTier = 'free' | 'premium';

export type ReviewStatus = 'draft' | 'reviewed' | 'needs-legal-review';

export interface ContractField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'textarea' | 'select';
  required: boolean;
  placeholder?: string;
  options?: string[];
  group: string;
  groupLabel: string;
}

export interface ContractClause {
  id: string;
  title: string;
  text: string;
  required: boolean;
  defaultEnabled: boolean;
  detail?: ContractField;
  details?: ContractField[];
}

export function clauseDetails(clause: ContractClause) {
  return clause.details ?? (clause.detail ? [clause.detail] : []);
}

export interface ContractTemplate {
  templateId: ContractTemplateId;
  version: string;
  title: string;
  description: string;
  fields: ContractField[];
  requiredFields: string[];
  clauses: ContractClause[];
  optionalClauses: ContractClause[];
  disclaimers: string[];
  pricingTier: PricingTier;
  lastReviewedAt: string;
  reviewStatus: ReviewStatus;
}

export interface GeneratedContract {
  templateId: ContractTemplateId;
  templateVersion: string;
  createdAt: number;
  userInputs: Record<string, string>;
  selectedClauses: string[];
  renderedText: string;
  textHash: string;
  disclaimerAccepted: boolean;
}

export type RentalLeaseInputs = Record<string, string>;

export type ConstructionContractorInputs = Record<string, string>;

function validatePartiesAndDates(
  inputs: Record<string, string>,
  parties: string[],
  errors: Record<string, string>,
) {
  for (const party of parties) {
    const id = inputs[`${party}.nationalId`]?.trim();
    const phone = inputs[`${party}.phone`]?.trim();
    const registration = inputs[`${party}.registrationNo`]?.trim();
    if (registration && !/^\d+$/.test(toEnglishDigits(registration))) {
      errors[`${party}.registrationNo`] = 'شماره ثبت را با رقم وارد کنید.';
    }
    if (id && !contractNationalId(id)) {
      errors[`${party}.nationalId`] = 'کد ملی باید ۱۰ رقمی و دارای رقم کنترل معتبر باشد.';
    }
    if (phone && !contractPhone(phone)) {
      errors[`${party}.phone`] = 'شماره موبایل یا تلفن ثابت با پیش‌شماره را درست وارد کنید.';
    }
  }
  for (const key of ['startDate', 'endDate', 'deliveryDate', 'signingDate']) {
    if (inputs[key]?.trim() && contractDate(inputs[key]) === null) {
      errors[key] = 'تاریخ معتبر وارد کنید.';
    }
  }
  const start = contractDate(inputs['startDate'] ?? '');
  const end = contractDate(inputs['endDate'] ?? '');
  const delivery = contractDate(inputs['deliveryDate'] ?? '');
  if (start !== null && end !== null && start >= end) {
    errors['endDate'] = 'تاریخ پایان باید بعد از تاریخ شروع باشد.';
  }
  if (end !== null && delivery !== null && delivery > end) {
    errors['deliveryDate'] = 'تاریخ تحویل نمی‌تواند بعد از پایان قرارداد باشد.';
  }
}

export function validateRentalLease(inputs: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  const required: Array<[string, string]> = [
    ['landlord.name', 'نام موجر الزامی است'],
    ['landlord.nationalId', 'کد ملی موجر الزامی است'],
    ['landlord.phone', 'تلفن موجر الزامی است'],
    ['landlord.address', 'آدرس موجر الزامی است'],
    ['tenant.name', 'نام مستأجر الزامی است'],
    ['tenant.nationalId', 'کد ملی مستأجر الزامی است'],
    ['tenant.phone', 'تلفن مستأجر الزامی است'],
    ['tenant.address', 'آدرس مستأجر الزامی است'],
    ['property.address', 'آدرس ملک الزامی است'],
    ['property.postalCode', 'کد پستی الزامی است'],
    ['property.area', 'متراژ الزامی است'],
    ['property.deedType', 'نوع سند الزامی است'],
    ['signingDate', 'تاریخ تنظیم الزامی است'],
    ['startDate', 'تاریخ شروع الزامی است'],
    ['endDate', 'تاریخ پایان الزامی است'],
    ['deliveryDate', 'تاریخ تحویل الزامی است'],
    ['depositAmount', 'مبلغ ودیعه الزامی است'],
    ['monthlyRent', 'مبلغ اجاره الزامی است'],
    ['paymentDay', 'روز پرداخت الزامی است'],
    ['paymentMethod', 'روش پرداخت الزامی است'],
  ];
  for (const [field, msg] of required) {
    if (!inputs[field]?.trim()) {
      errors[field] = msg;
    }
  }
  validatePartiesAndDates(inputs, ['landlord', 'tenant'], errors);
  const postalCode = inputs['property.postalCode']?.trim();
  if (
    postalCode &&
    (!/^\d{5}-?\d{5}$/.test(toEnglishDigits(postalCode)) || !isValidIranianPostalCode(postalCode))
  ) {
    errors['property.postalCode'] = 'کد پستی ۱۰ رقمی معتبر وارد کنید.';
  }
  const area = inputs['property.area']?.trim();
  if (area && (contractNumber(area, true) ?? 0) <= 0) {
    errors['property.area'] = 'متراژ باید عددی بزرگ‌تر از صفر باشد.';
  }
  for (const key of ['depositAmount', 'monthlyRent']) {
    if (inputs[key]?.trim() && contractNumber(inputs[key]) === null) {
      errors[key] = 'مبلغ را به تومان و به صورت عدد صحیح غیرمنفی وارد کنید.';
    }
  }
  if (
    contractNumber(inputs['depositAmount'] ?? '') === 0 &&
    contractNumber(inputs['monthlyRent'] ?? '') === 0
  ) {
    errors['monthlyRent'] = 'ودیعه و اجاره نمی‌توانند هر دو صفر باشند.';
  }
  const day = toEnglishDigits(inputs['paymentDay']?.trim() ?? '');
  if (day && !/^(?:اول|0?[1-9]|[12]\d|3[01])(?: هر ماه)?$/.test(day)) {
    errors['paymentDay'] = 'روز پرداخت را با عددی بین ۱ تا ۳۱ وارد کنید.';
  }
  return errors;
}

export function validateConstructionContractor(
  inputs: Record<string, string>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const required: Array<[string, string]> = [
    ['client.name', 'نام کارفرما الزامی است'],
    ['client.nationalId', 'کد ملی کارفرما الزامی است'],
    ['client.phone', 'تلفن کارفرما الزامی است'],
    ['client.address', 'آدرس کارفرما الزامی است'],
    ['contractor.name', 'نام پیمانکار الزامی است'],
    ['contractor.nationalId', 'کد ملی پیمانکار الزامی است'],
    ['contractor.phone', 'تلفن پیمانکار الزامی است'],
    ['contractor.address', 'آدرس پیمانکار الزامی است'],
    ['projectTitle', 'عنوان پروژه الزامی است'],
    ['projectAddress', 'آدرس پروژه الزامی است'],
    ['scopeOfWork', 'شرح خدمات الزامی است'],
    ['deliverables', 'تحویل‌ها الزامی است'],
    ['signingDate', 'تاریخ تنظیم الزامی است'],
    ['startDate', 'تاریخ شروع الزامی است'],
    ['endDate', 'تاریخ پایان الزامی است'],
    ['contractAmount', 'مبلغ قرارداد الزامی است'],
  ];
  for (const [field, msg] of required) {
    if (!inputs[field]?.trim()) {
      errors[field] = msg;
    }
  }
  validatePartiesAndDates(inputs, ['client', 'contractor'], errors);
  const amount = contractNumber(inputs['contractAmount'] ?? '');
  if (inputs['contractAmount']?.trim() && (amount === null || amount === 0)) {
    errors['contractAmount'] = 'مبلغ قرارداد باید عدد صحیح مثبت به تومان باشد.';
  }
  const advance = contractNumber(inputs['advancePayment'] ?? '');
  if (
    inputs['advancePayment']?.trim() &&
    (advance === null || (amount !== null && advance > amount))
  ) {
    errors['advancePayment'] = 'پیش‌پرداخت را با عدد صحیح بین صفر و مبلغ قرارداد وارد کنید.';
  }
  const schedule = reconcileSchedule(inputs);
  if (schedule.error) {
    errors['paymentStructure'] = schedule.error;
  }
  return errors;
}

export function validateClauseDetails(fields: ContractField[], values: Record<string, string>) {
  const errors: Record<string, string> = {};
  for (const { id, label } of fields) {
    const value = values[id]?.trim() ?? '';
    if (!value || /^[.\s…_-]+$/.test(value)) {
      errors[id] = `${label} الزامی است.`;
    } else if (id === 'guarantorNationalId' && !contractNationalId(value)) {
      errors[id] = 'کد ملی ضامن معتبر نیست.';
    } else if (id === 'guarantorName' && !/\p{L}/u.test(value)) {
      errors[id] = 'نام ضامن را وارد کنید.';
    } else if (id === 'storageArea' && (contractNumber(value, true) ?? 0) <= 0) {
      errors[id] = 'مساحت انباری باید عددی بزرگ‌تر از صفر باشد.';
    } else if (id === 'warrantyMonths' && (contractNumber(value) ?? 0) <= 0) {
      errors[id] = 'مدت گارانتی باید تعداد ماه صحیح و مثبت باشد.';
    }
  }
  return errors;
}
