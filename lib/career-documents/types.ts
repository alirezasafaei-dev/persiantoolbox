import { toEnglishDigits } from '@/shared/utils/numbers';
import { contractPhone } from '@/lib/contract-tools/field-values';
import { civilDateText } from './calculations';

export type CareerDocumentType = 'resume-fa' | 'resume-en' | 'cover-letter';

export interface ResumeProfile {
  fullName: string;
  email?: string;
  phone?: string;
  address?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  photoDataUrl?: string;
  summary?: string;
}

export interface ResumeExperience {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate?: string;
  isCurrent?: boolean;
  description: string;
}

export interface ResumeEducation {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate?: string;
  description?: string;
}

export interface ResumeSkill {
  id: string;
  name: string;
  level?: 'مبتدی' | 'متوسط' | 'پیشرفته' | 'حرفه‌ای';
}

export interface ResumeLanguage {
  id: string;
  name: string;
  level?: 'مبتدی' | 'متوسط' | 'خوب' | 'عالی' | 'مادری';
}

export interface ResumeProject {
  id: string;
  name: string;
  description?: string;
  url?: string;
  technologies?: string;
}

export interface ResumeCertification {
  id: string;
  name: string;
  issuer?: string;
  date?: string;
  url?: string;
}

export interface ResumeDraft {
  id: string;
  documentType: CareerDocumentType;
  createdAt: string;
  updatedAt: string;
  profile: ResumeProfile;
  experiences: ResumeExperience[];
  education: ResumeEducation[];
  skills: ResumeSkill[];
  languages: ResumeLanguage[];
  projects: ResumeProject[];
  certifications: ResumeCertification[];
  includeContact?: boolean;
  coverLetterRecipient?: string;
  coverLetterCompany?: string;
  coverLetterPosition?: string;
  coverLetterBody?: string;
  templateId: string;
}

export interface CareerDocumentTemplate {
  id: string;
  documentType: CareerDocumentType;
  title: string;
  description: string;
  isRtl: boolean;
}

export interface CareerFeatureGate {
  canExportPdf: boolean;
  canExportDocx: boolean;
  canUsePhoto: boolean;
  canSaveDraft: boolean;
  maxDrafts: number;
  hasWatermark: boolean;
  hasAdvancedStyling: boolean;
}

export const DISCLAIMER =
  'این ابزار صرفاً برای ساخت پیش‌نویس رزومه، کاورلتر و اسناد شغلی بر اساس اطلاعات واردشده توسط کاربر است و جایگزین مشاوره شغلی، مهاجرتی، حقوقی یا تضمین استخدام نیست. مسئولیت صحت اطلاعات، بررسی نهایی، ارسال و استفاده از خروجی بر عهده کاربر است.';

export const PRIVACY_TEXT =
  'اطلاعات رزومه تا حد امکان در مرورگر شما پردازش می‌شود و برای ساخت خروجی نیازی به ارسال اطلاعات به سرور نیست.';

export const WATERMARK_TEXT = 'ساخته‌شده با PersianToolbox';

export function webLink(raw?: string): string | null {
  const text = raw?.trim();
  if (!text || !/^https?:\/\//i.test(text) || /[\s\\]/u.test(text)) {
    return null;
  }
  try {
    const url = new URL(text);
    return url.username || url.password ? null : url.href;
  } catch {
    return null;
  }
}

export function localPhoto(value: string) {
  return /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+=*$/i.test(
    value,
  );
}

function contactErrors(profile: ResumeProfile) {
  const errors: string[] = [];
  if (profile.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
    errors.push('ایمیل نامعتبر است');
  }
  const phone = toEnglishDigits(profile.phone?.trim() ?? '');
  if (phone) {
    const compact = phone.replace(/[\s()-]/g, '');
    const shape = /^\+?\d+(?:[ -]\d+)*$/.test(phone.replace(/\((\d+)\)/g, '$1'));
    const valid = /^(?:0(?!0)|\+98|0098)/.test(compact)
      ? contractPhone(compact)
      : /^(?:\+|00)?[1-9]\d{6,14}$/.test(compact);
    if (!shape || !valid) {
      errors.push('تلفن معتبر با پیش‌شماره شهر یا کشور وارد کنید');
    }
  }
  return errors;
}

export function validateProfile(
  profile: ResumeProfile,
  coverLetter = false,
  includeContact = false,
): string[] {
  const errors: string[] = [];
  if (!profile.fullName?.trim()) {
    errors.push('نام و نام خانوادگی الزامی است');
  }
  if (!coverLetter || includeContact) {
    errors.push(...contactErrors(profile));
  }
  if (!coverLetter) {
    for (const [label, raw] of [
      ['لینکدین', profile.linkedin],
      ['گیت‌هاب', profile.github],
      ['پورتفولیو', profile.portfolio],
    ] as const) {
      if (raw?.trim() && !webLink(raw)) {
        errors.push(`نشانی ${label} را با https:// یا http:// وارد کنید`);
      }
    }
    if (profile.photoDataUrl && !localPhoto(profile.photoDataUrl)) {
      errors.push('تصویر پروفایل معتبر نیست. تصویر را حذف یا دوباره انتخاب کنید.');
    }
  }
  return errors;
}

function dateRangeErrors(start: string, end: string, row: number) {
  const errors: string[] = [];
  const first = civilDateText(start);
  const last = civilDateText(end);
  if (!first && (start.trim() || end.trim())) {
    errors.push(`تاریخ شروع ردیف ${row} را بررسی کنید`);
  }
  if (end.trim() && (!last || (first && last < first))) {
    errors.push(`تاریخ پایان ردیف ${row} باید معتبر و برابر یا بعد از تاریخ شروع باشد`);
  }
  return errors;
}

export function validateEducation(education: ResumeEducation[]) {
  return education.flatMap((entry, index) =>
    dateRangeErrors(entry.startDate ?? '', entry.endDate ?? '', index + 1),
  );
}

export function validateProjects(projects: ResumeProject[]) {
  return projects.flatMap(({ url }, index) =>
    url?.trim() && !webLink(url)
      ? [`نشانی پروژه ردیف ${index + 1} را با https:// یا http:// وارد کنید`]
      : [],
  );
}

export function validateCertifications(certifications: ResumeCertification[]) {
  return certifications.flatMap(({ url, date }, index) => {
    const errors: string[] = [];
    if (url?.trim() && !webLink(url)) {
      errors.push(`نشانی گواهی ردیف ${index + 1} را با https:// یا http:// وارد کنید`);
    }
    if (date?.trim() && !civilDateText(date)) {
      errors.push(`تاریخ گواهی ردیف ${index + 1} معتبر نیست`);
    }
    return errors;
  });
}

export function validateExperiences(experiences: ResumeExperience[]): string[] {
  const errors: string[] = [];
  for (let i = 0; i < experiences.length; i++) {
    const exp = experiences[i];
    if (exp) {
      errors.push(
        ...dateRangeErrors(exp.startDate ?? '', exp.isCurrent ? '' : (exp.endDate ?? ''), i + 1),
      );
    }
    if (!exp?.company?.trim()) {
      errors.push(`نام شرکت ردیف ${i + 1} الزامی است`);
    }
    if (!exp?.position?.trim()) {
      errors.push(`سمت شغلی ردیف ${i + 1} الزامی است`);
    }
  }
  return errors;
}

export function validateCoverLetter(
  profile: ResumeProfile,
  body?: string,
  includeContact = false,
): string[] {
  const errors: string[] = [];
  if (!profile.fullName?.trim()) {
    errors.push('نام فرستنده الزامی است');
  }
  if (includeContact) {
    errors.push(...contactErrors(profile));
  }
  if (!body?.trim()) {
    errors.push('متن نامه الزامی است');
  }
  return errors;
}
