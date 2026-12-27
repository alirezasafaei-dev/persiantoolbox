import type {
  CareerDocumentType,
  ResumeExperience,
  ResumeEducation,
  ResumeSkill,
  ResumeLanguage,
  ResumeProject,
  ResumeCertification,
} from './types';

import { contractDate } from '@/lib/contract-tools/field-values';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { formatDate as formatCivilDate, getCurrentDate } from '@/lib/contract-tools/civil-date';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(num: number | string): string {
  return String(num).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

// Older drafts can contain Jalali dates or Gregorian months. Normalize for
// comparison and display without mutating the saved value or reading local time.
export function civilDateText(dateStr: string): string {
  const raw = toEnglishDigits(dateStr.trim());
  const order = contractDate(/^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : raw);
  if (!order) {
    return '';
  }
  const day = String(order).padStart(8, '0');
  const iso = [day.slice(0, 4), day.slice(4, 6), day.slice(6)].join('-');
  return formatCivilDate(iso) ? iso : '';
}

export function formatDate(dateStr: string): string {
  return formatCivilDate(civilDateText(dateStr));
}

export { getCurrentDate };

export function formatDateEn(dateStr: string): string {
  if (!dateStr) {
    return '';
  }
  const civil = civilDateText(dateStr);
  if (!civil) {
    return '';
  }
  const d = new Date(`${civil}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function generateResumeId(): string {
  return `resume_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getDocumentTitle(type: CareerDocumentType): string {
  const titles: Record<CareerDocumentType, string> = {
    'resume-fa': 'رزومه فارسی',
    'resume-en': 'رزومه انگلیسی',
    'cover-letter': 'کاورلتر',
  };
  return titles[type];
}

export function createEmptyExperience(): ResumeExperience {
  return {
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    company: '',
    position: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
    description: '',
  };
}

export function createEmptyEducation(): ResumeEducation {
  return {
    id: `edu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    institution: '',
    degree: '',
    field: '',
    startDate: '',
    endDate: '',
    description: '',
  };
}

export function createEmptySkill(): ResumeSkill {
  return {
    id: `skill_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    level: 'متوسط',
  };
}

export function createEmptyLanguage(): ResumeLanguage {
  return {
    id: `lang_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    level: 'متوسط',
  };
}

export function createEmptyProject(): ResumeProject {
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    description: '',
    url: '',
    technologies: '',
  };
}

export function createEmptyCertification(): ResumeCertification {
  return {
    id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    issuer: '',
    date: '',
    url: '',
  };
}
