import { describe, expect, it } from 'vitest';
import { renderDocument } from '@/lib/career-documents/render';
import type { ResumeDraft } from '@/lib/career-documents/types';
import { validateCertificate, type WorkCertificateData } from '@/lib/work-certificate/types';
import { renderCertificate } from '@/lib/work-certificate/render';
import { validateEmployment, type EmploymentData } from '@/lib/business-employment/types';
import { renderEmployment } from '@/lib/business-employment/render';

const now = '2027-04-01';
const cv: ResumeDraft = {
  id: 'test',
  documentType: 'resume-en',
  createdAt: now,
  updatedAt: now,
  templateId: 'professional',
  profile: { fullName: 'Sample', phone: 'Sample < contact' },
  experiences: [
    {
      id: 'current',
      company: 'Sample',
      position: 'Sample',
      startDate: '2020-01-01',
      isCurrent: true,
      description: '',
    },
  ],
  education: [],
  skills: [],
  languages: [],
  projects: [],
  certifications: [],
};
const cert: WorkCertificateData = {
  employeeName: 'نمونه',
  nationalId: '۰۰۱۲۳۴۵۶۷۹',
  position: 'کارشناس',
  employerName: 'شرکت نمونه',
  startDate: '2026-03-21',
  endDate: now,
  isCurrent: false,
  issuerName: 'نمونه',
  issuerPosition: 'مدیر',
  certificateDate: '2027-04-02',
  templateId: 'formal',
  salary: '۵۰٬۰۰۰٬۰۰۰',
};
const contract: EmploymentData = {
  employerName: 'نمونه',
  employerNationalId: '0012345679',
  employerPhone: '09000000000',
  employerAddress: 'نشانی نمونه',
  employeeName: 'نمونه',
  employeeNationalId: '0098765434',
  employeePhone: '09000000001',
  employeeAddress: 'نشانی نمونه',
  jobTitle: 'کارشناس',
  workplace: 'دفتر',
  startDate: '2026-03-21',
  contractType: 'permanent',
  baseSalary: '۵۰٬۰۰۰٬۰۰۰',
  insuranceType: 'تأمین اجتماعی',
  dailyWorkingHours: '۸',
  weeklyDaysOff: 'جمعه',
  annualLeave: '۲۶',
  templateId: 'standard',
  additionalClauses: [],
};

describe('career documents use valid and consistent data', () => {
  it('escapes the full contact line and includes the start date of the current role in both languages', () => {
    const en = renderDocument(cv, { rtl: false });
    expect(en).toContain('Sample &lt; contact');
    expect(en).toContain('Jan 2020');
    expect(en).toContain('Present');
    const fa = renderDocument({ ...cv, documentType: 'resume-fa' }, { rtl: true });
    expect(fa).toContain('تاکنون');
    expect(fa).toContain('۱۳۹۸/۱۰/۱۱');
  });
  it('renders a saved experience without an optional description', () => {
    const [exp] = cv.experiences;
    if (!exp) throw new Error('Missing fixture experience');
    const legacy = { ...exp, description: undefined } as unknown as typeof exp;
    expect(() => renderDocument({ ...cv, experiences: [legacy] }, { rtl: false })).not.toThrow();
  });
  it('accepts valid grouped Persian pay and citizenship identifiers', () => {
    expect(validateCertificate(cert)).toEqual([]);
    expect(validateEmployment(contract)).toEqual([]);
  });
  it.each([
    { salary: '-1' },
    { nationalId: '۱۲۳' },
    { endDate: '' },
    { certificateDate: '2025-01-01' },
    { certificateDate: '2026-04-01' },
  ])('rejects invalid work certificate %j', (update) =>
    expect(validateCertificate({ ...cert, ...update })).not.toEqual([]),
  );
  it('uses the work-completion reference only after employment ends', () => {
    const completed = renderCertificate(cert, { watermark: false });
    expect(completed).toContain('ماده ۱۸۷');
    expect(completed).not.toContain('ماده ۲۴');
    const current = renderCertificate(
      { ...cert, isCurrent: true, reasonForLeaving: 'سطر خاتمه آزمایشی' },
      { watermark: false },
    );
    expect(current).not.toContain('ماده ۱۸۷');
    expect(current).not.toContain('سطر خاتمه آزمایشی');
  });
  it.each([
    { employeePhone: 'abc' },
    { employeeNationalId: '0000000000' },
    { baseSalary: '-100' },
    { dailyWorkingHours: '99' },
    { annualLeave: '-1' },
    { startDate: '2027-02-29' },
    { contractType: 'fixed-term' as const },
    { contractType: 'fixed-term' as const, endDate: '2025-01-01' },
    { contractType: 'probationary' as const },
  ])('rejects invalid employment contract %j', (update) =>
    expect(validateEmployment({ ...contract, ...update })).not.toEqual([]),
  );
  it('includes the trial clause only with an agreed probation period', () => {
    expect(renderEmployment(contract, { watermark: false })).not.toContain(
      'دوره آزمایشی این قرارداد',
    );
    expect(
      renderEmployment({ ...contract, probationaryPeriod: '۱' }, { watermark: false }),
    ).toContain('دوره آزمایشی');
  });
});
