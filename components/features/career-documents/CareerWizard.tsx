'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Button } from '@/components/ui';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import { useExportToken } from '@/shared/hooks/useExportToken';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import { useExportFunnel } from '@/shared/analytics/useExportFunnel';
import type {
  ResumeDraft,
  CareerDocumentType,
  ResumeProfile,
  ResumeExperience,
  ResumeEducation,
  ResumeSkill,
  ResumeLanguage,
  ResumeProject,
  ResumeCertification,
} from '@/lib/career-documents/types';
import {
  DISCLAIMER,
  PRIVACY_TEXT,
  validateProfile,
  validateExperiences,
  validateCoverLetter,
} from '@/lib/career-documents/types';
import { DOCUMENT_TYPES, FEATURE_GATES } from '@/lib/career-documents/schemas';
import { renderDocument } from '@/lib/career-documents/render';
import {
  saveDraft,
  loadDrafts,
  loadDraft,
  canSaveDraft,
  createDraftId,
} from '@/lib/career-documents/draft-storage';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/career-documents/export';

import CareerTypeSelector from './CareerTypeSelector';
import ProfileForm from './ProfileForm';
import SummaryEditor from './SummaryEditor';
import CoverLetterEditor from './CoverLetterEditor';
import SectionEditor from './SectionEditor';
import CareerPreview from './CareerPreview';

type Step =
  | 'type-select'
  | 'profile'
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'projects'
  | 'certifications'
  | 'settings'
  | 'preview'
  | 'export';

const RESUME_STEP_ORDER: Step[] = [
  'type-select',
  'profile',
  'summary',
  'experience',
  'education',
  'skills',
  'languages',
  'projects',
  'certifications',
  'settings',
  'preview',
  'export',
];

const COVER_LETTER_STEP_ORDER: Step[] = [
  'type-select',
  'profile',
  'summary',
  'settings',
  'preview',
  'export',
];

const STEP_LABELS: Record<Step, string> = {
  'type-select': 'انتخاب نوع سند',
  profile: 'اطلاعات فردی',
  summary: 'خلاصه حرفه‌ای',
  experience: 'سوابق شغلی',
  education: 'تحصیلات',
  skills: 'مهارت‌ها',
  languages: 'زبان‌ها',
  projects: 'پروژه‌ها / نمونه‌کارها',
  certifications: 'گواهینامه‌ها و افتخارات',
  settings: 'تنظیمات قالب',
  preview: 'پیش‌نمایش',
  export: 'دانلود',
};

type Props = {
  initialDocumentType?: CareerDocumentType;
  isPremium?: boolean;
};

function createEmptyProfile(): ResumeProfile {
  return {
    fullName: '',
    email: '',
    phone: '',
    address: '',
    linkedin: '',
    github: '',
    portfolio: '',
    photoDataUrl: '',
    summary: '',
  };
}

export default function CareerWizard({
  initialDocumentType,
  isPremium: premiumOverride = false,
}: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const exportPending = useRef(false);
  const [isExporting, setIsExporting] = useState(false);
  const [step, setStep] = useState<Step>(() => (initialDocumentType ? 'profile' : 'type-select'));
  const [documentType, setDocumentType] = useState<CareerDocumentType | null>(
    initialDocumentType ?? null,
  );
  const [profile, setProfile] = useState<ResumeProfile>(createEmptyProfile);
  const [summary, setSummary] = useState('');
  const [experiences, setExperiences] = useState<ResumeExperience[]>([]);
  const [education, setEducation] = useState<ResumeEducation[]>([]);
  const [skills, setSkills] = useState<ResumeSkill[]>([]);
  const [languages, setLanguages] = useState<ResumeLanguage[]>([]);
  const [projects, setProjects] = useState<ResumeProject[]>([]);
  const [certifications, setCertifications] = useState<ResumeCertification[]>([]);
  const [coverLetterRecipient, setCoverLetterRecipient] = useState('');
  const [coverLetterCompany, setCoverLetterCompany] = useState('');
  const [coverLetterPosition, setCoverLetterPosition] = useState('');
  const [coverLetterBody, setCoverLetterBody] = useState('');
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [draftId] = useState(() => createDraftId());
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [draftLimitReached, setDraftLimitReached] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const { requestToken, confirmExport, cancelReservation } = useExportToken();
  const {
    trackExportClick,
    trackUpgradeView,
    trackTokenIssued,
    trackExportConfirm,
    trackExportCancel,
  } = useExportFunnel('career', 'resume-builder', isPremium);

  const featureGate = documentType
    ? (() => {
        if (isPremium) {
          return FEATURE_GATES[documentType].premium;
        }
        return FEATURE_GATES[documentType].free;
      })()
    : null;

  const isCoverLetter = documentType === 'cover-letter';
  const stepOrder = isCoverLetter ? COVER_LETTER_STEP_ORDER : RESUME_STEP_ORDER;
  const stepIndex = stepOrder.indexOf(step);
  const progress = stepOrder.length > 1 ? ((stepIndex + 1) / stepOrder.length) * 100 : 0;

  const rtl = documentType !== 'resume-en';

  useEffect(() => {
    if (!documentType) {
      return;
    }
    const drafts = loadDrafts().filter((d) => d.documentType === documentType);
    const latest = drafts[drafts.length - 1];
    if (latest) {
      setProfile(latest.profile);
      setSummary(latest.profile.summary ?? '');
      setExperiences(latest.experiences);
      setEducation(latest.education);
      setSkills(latest.skills);
      setLanguages(latest.languages);
      setProjects(latest.projects);
      setCertifications(latest.certifications);
      setCoverLetterRecipient(latest.coverLetterRecipient ?? '');
      setCoverLetterCompany(latest.coverLetterCompany ?? '');
      setCoverLetterPosition(latest.coverLetterPosition ?? '');
      setCoverLetterBody(latest.coverLetterBody ?? '');
    }
  }, [documentType]);

  const draft: ResumeDraft | null = useMemo(() => {
    if (!documentType) {
      return null;
    }
    return {
      id: draftId,
      documentType,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      profile: { ...profile, summary },
      experiences,
      education,
      skills,
      languages,
      projects,
      certifications,
      templateId: documentType,
      ...(coverLetterRecipient ? { coverLetterRecipient } : {}),
      ...(coverLetterCompany ? { coverLetterCompany } : {}),
      ...(coverLetterPosition ? { coverLetterPosition } : {}),
      ...(coverLetterBody ? { coverLetterBody } : {}),
    };
  }, [
    documentType,
    profile,
    summary,
    experiences,
    education,
    skills,
    languages,
    projects,
    certifications,
    coverLetterRecipient,
    coverLetterCompany,
    coverLetterPosition,
    coverLetterBody,
    draftId,
  ]);

  useEffect(() => {
    if (!draft) {
      return;
    }
    const isExistingDraft = loadDraft(draft.id) !== undefined;
    if (isExistingDraft || isPremium || canSaveDraft(draft.documentType)) {
      setDraftLimitReached(false);
      const timer = setTimeout(() => {
        saveDraft(draft);
      }, 1000);
      return () => clearTimeout(timer);
    }
    setDraftLimitReached(true);
    return undefined;
  }, [draft, isPremium]);

  const handleTypeSelect = useCallback((type: CareerDocumentType) => {
    setDocumentType(type);
    setStepErrors([]);
  }, []);

  const validateCurrentStep = useCallback((): string[] => {
    switch (step) {
      case 'profile':
        return validateProfile(profile);
      case 'experience':
        return validateExperiences(experiences);
      case 'summary':
        if (isCoverLetter) {
          return validateCoverLetter(profile, coverLetterBody);
        }
        if (!summary.trim()) {
          return ['خلاصه حرفه‌ای الزامی است'];
        }
        return [];
      default:
        return [];
    }
  }, [step, profile, experiences, summary, isCoverLetter, coverLetterBody]);

  const goNext = useCallback(() => {
    const errors = validateCurrentStep();
    if (errors.length > 0) {
      setStepErrors(errors);
      return;
    }
    setStepErrors([]);
    const idx = stepOrder.indexOf(step);
    if (idx < stepOrder.length - 1) {
      setStep(stepOrder[idx + 1] as Step);
    }
  }, [step, stepOrder, validateCurrentStep]);

  const goBack = useCallback(() => {
    setStepErrors([]);
    const idx = stepOrder.indexOf(step);
    if (idx > 0) {
      setStep(stepOrder[idx - 1] as Step);
    }
  }, [step, stepOrder]);

  const handleProfileChange = useCallback(
    (newProfile: ResumeProfile) => {
      setProfile(newProfile);
      setSummary(newProfile.summary ?? summary);
    },
    [summary],
  );

  const handleCoverLetterChange = useCallback(
    (fields: { recipient: string; company: string; position: string; body: string }) => {
      setCoverLetterRecipient(fields.recipient);
      setCoverLetterCompany(fields.company);
      setCoverLetterPosition(fields.position);
      setCoverLetterBody(fields.body);
    },
    [],
  );

  const html = useMemo(() => {
    if (!draft) {
      return '';
    }
    return renderDocument(draft, {
      watermark: featureGate?.hasWatermark ?? true,
      rtl,
    });
  }, [draft, featureGate, rtl]);

  const validateOutput = useCallback(() => {
    const errors = isCoverLetter
      ? validateCoverLetter(profile, coverLetterBody)
      : [
          ...validateProfile(profile),
          ...validateExperiences(experiences),
          ...(!summary.trim() ? ['خلاصه حرفه‌ای الزامی است'] : []),
        ];
    if (errors.length) {
      setStepErrors(errors);
    }
    return !errors.length;
  }, [isCoverLetter, profile, coverLetterBody, experiences, summary]);

  const handleExportHtml = useCallback(() => {
    if (!html || !validateOutput()) {
      return;
    }
    trackExportClick('html');
    const title = DOCUMENT_TYPES.find((t) => t.documentType === documentType)?.title ?? 'document';
    exportAsHtml(html, `${title}.html`);
  }, [html, documentType, trackExportClick, validateOutput]);

  const handlePrint = useCallback(() => {
    if (!html || !validateOutput()) {
      return;
    }
    trackExportClick('print');
    exportAsPrintableHtml(html);
  }, [html, trackExportClick, validateOutput]);

  const handlePaidExport = useCallback(
    async (format: 'pdf' | 'docx') => {
      if (
        !draft ||
        !html ||
        !featureGate?.[format === 'pdf' ? 'canExportPdf' : 'canExportDocx'] ||
        !isPremium ||
        exportPending.current ||
        !validateOutput()
      ) {
        return;
      }
      exportPending.current = true;
      setIsExporting(true);
      setStepErrors([]);
      try {
        trackExportClick(format);
        const result = await requestToken('career');
        if (!result) {
          trackTokenIssued(format, 'error');
          setStepErrors(['خطا در دریافت مجوز خروجی. لطفاً دوباره تلاش کنید.']);
          return;
        }
        trackTokenIssued(format, 'success');
        try {
          const filename = documentType ?? 'career-document';
          if (format === 'pdf') {
            await downloadPdf(html, filename, rtl);
          } else {
            await downloadDocx(draft, filename);
          }
          if (result.reservationId) {
            if (!(await confirmExport(result.reservationId))) {
              setStepErrors(['ثبت مصرف اعتبار تأیید نشد. مانده اعتبار را در حساب بررسی کنید.']);
              return;
            }
            trackExportConfirm(format);
          }
        } catch {
          if (result.reservationId) {
            if (await cancelReservation(result.reservationId)) {
              trackExportCancel(format);
            }
          }
          setStepErrors([
            'خطا در دانلود خروجی. اگر اعتباری کسر شده است، وضعیت آن را در حساب خود بررسی کنید.',
          ]);
        }
      } catch {
        setStepErrors(['خطا در دانلود خروجی. لطفاً دوباره تلاش کنید.']);
      } finally {
        exportPending.current = false;
        setIsExporting(false);
      }
    },
    [
      draft,
      html,
      featureGate,
      isPremium,
      documentType,
      rtl,
      requestToken,
      confirmExport,
      cancelReservation,
      trackExportClick,
      trackTokenIssued,
      trackExportConfirm,
      trackExportCancel,
      validateOutput,
    ],
  );

  const canGoNext = step !== 'export';

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">
            {documentType
              ? (DOCUMENT_TYPES.find((t) => t.documentType === documentType)?.title ??
                'رزومه‌ساز حرفه‌ای')
              : 'رزومه‌ساز حرفه‌ای'}
          </h1>
        </div>
        <p className="text-sm text-(--text-muted)">
          ساخت رزومه فارسی، رزومه انگلیسی و کاورلتر — پردازش متن در مرورگر
        </p>
      </div>

      <nav aria-label="مراحل سند" className="space-y-2">
        <div className="flex items-center gap-2 text-xs overflow-x-auto pb-1">
          {stepOrder.map((s, i) => (
            <div key={s} className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${(() => {
                  if (i < stepIndex) {
                    return 'bg-success text-(--text-inverted)';
                  }
                  if (i === stepIndex) {
                    return 'bg-primary text-(--text-inverted)';
                  }
                  return 'bg-(--surface-2) text-(--text-muted)';
                })()}`}
              >
                {i < stepIndex ? '✓' : i + 1}
              </span>
              <span
                className={`${i === stepIndex ? 'text-(--text-primary) font-bold' : 'text-(--text-muted)'}`}
              >
                {STEP_LABELS[s]}
              </span>
              {i < stepOrder.length - 1 && <span className="text-(--text-muted)">←</span>}
            </div>
          ))}
        </div>
        <div className="h-1.5 rounded-full bg-(--surface-2)">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </nav>

      {featureGate?.hasWatermark && step !== 'type-select' ? (
        <div className="rounded-md border border-warning/20 bg-warning/5 p-3 flex items-center gap-2">
          <span className="text-sm">⚠️</span>
          <p className="text-xs text-warning">
            نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد. برای حذف واترمارک ارتقا دهید.
          </p>
        </div>
      ) : null}

      <Card className="p-6">
        {stepErrors.length > 0 && (
          <div className="mb-4 rounded-md border border-danger/20 bg-danger/5 p-3">
            {stepErrors.map((e, i) => (
              <p key={i} className="text-xs text-danger" role="alert">
                {e}
              </p>
            ))}
          </div>
        )}

        {draftLimitReached ? (
          <div className="mb-4 rounded-md border border-warning/20 bg-warning/5 p-3">
            <p className="text-xs text-warning">
              حداکثر ۲ پیش‌نویس رایگان ذخیره شده است. برای ذخیره بیشتر، اشتراک حرفه‌ای تهیه کنید.
            </p>
          </div>
        ) : null}

        {step === 'type-select' && (
          <CareerTypeSelector selected={documentType} onSelect={handleTypeSelect} />
        )}

        {step === 'profile' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">اطلاعات فردی</h2>
            <ProfileForm
              profile={profile}
              errors={[]}
              onChange={handleProfileChange}
              isPremium={isPremium}
            />
          </div>
        )}

        {step === 'summary' && isCoverLetter ? (
          <CoverLetterEditor
            recipient={coverLetterRecipient}
            company={coverLetterCompany}
            position={coverLetterPosition}
            body={coverLetterBody}
            errors={stepErrors}
            onChange={handleCoverLetterChange}
          />
        ) : null}

        {step === 'summary' && !isCoverLetter && (
          <SummaryEditor value={summary} onChange={setSummary} />
        )}

        {step === 'experience' && (
          <SectionEditor
            sectionType="experience"
            items={experiences}
            onUpdate={(items) => setExperiences(items as ResumeExperience[])}
            errors={stepErrors}
          />
        )}

        {step === 'education' && (
          <SectionEditor
            sectionType="education"
            items={education}
            onUpdate={(items) => setEducation(items as ResumeEducation[])}
            errors={stepErrors}
          />
        )}

        {step === 'skills' && (
          <SectionEditor
            sectionType="skills"
            items={skills}
            onUpdate={(items) => setSkills(items as ResumeSkill[])}
            errors={stepErrors}
          />
        )}

        {step === 'languages' && (
          <SectionEditor
            sectionType="languages"
            items={languages}
            onUpdate={(items) => setLanguages(items as ResumeLanguage[])}
            errors={stepErrors}
          />
        )}

        {step === 'projects' && (
          <SectionEditor
            sectionType="projects"
            items={projects}
            onUpdate={(items) => setProjects(items as ResumeProject[])}
            errors={stepErrors}
          />
        )}

        {step === 'certifications' && (
          <SectionEditor
            sectionType="certifications"
            items={certifications}
            onUpdate={(items) => setCertifications(items as ResumeCertification[])}
            errors={stepErrors}
          />
        )}

        {step === 'settings' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">تنظیمات قالب</h2>
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-(--text-primary)">نوع سند</span>
                <span className="text-sm font-medium text-(--text-secondary)">
                  {DOCUMENT_TYPES.find((t) => t.documentType === documentType)?.title}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-(--text-primary)">جهت صفحه</span>
                <span className="text-sm font-medium text-(--text-secondary)">
                  {rtl ? 'راست‌به‌چپ (RTL)' : 'چپ‌به‌راست (LTR)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-(--text-primary)">نسخه</span>
                <span className="text-sm font-medium text-(--text-secondary)">
                  {isPremium ? 'پریمیوم' : 'رایگان'}
                </span>
              </div>
            </div>
            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
            </div>
          </div>
        )}

        {step === 'preview' && draft ? (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش سند</h2>
            <p className="text-sm text-(--text-muted)">
              سند را بررسی کنید. قبل از دانلود، سلب مسئولیت را تأیید کنید.
            </p>
            <CareerPreview draft={draft} showWatermark={featureGate?.hasWatermark ?? true} />
            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
            </div>
          </div>
        ) : null}

        {step === 'export' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">دانلود سند</h2>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={disclaimerAccepted}
                onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-(--border-light) text-primary focus:ring-primary"
                aria-label="تأیید سلب مسئولیت"
              />
              <span className="text-xs text-(--text-secondary) leading-5">{DISCLAIMER}</span>
            </label>

            {disclaimerAccepted ? (
              <div className="grid gap-3 md:grid-cols-2">
                <Button onClick={handleExportHtml} variant="primary">
                  دانلود HTML
                </Button>
                <Button onClick={handlePrint} variant="secondary">
                  چاپ
                </Button>
                {featureGate?.canExportPdf ? (
                  <div className="space-y-2">
                    <Button
                      onClick={() => handlePaidExport('pdf')}
                      disabled={isExporting}
                      variant="primary"
                    >
                      دانلود PDF
                    </Button>
                    <p className="text-xs text-(--text-muted)">
                      فایل PDF مستقیماً در مرورگر ساخته و دانلود می‌شود؛ هر خروجی تمیز ۱ اعتبار مصرف
                      می‌کند.
                    </p>
                  </div>
                ) : null}
                {featureGate?.canExportDocx && isDocxAvailable() ? (
                  <Button
                    onClick={() => handlePaidExport('docx')}
                    disabled={isExporting}
                    variant="primary"
                  >
                    دانلود Word
                  </Button>
                ) : null}
              </div>
            ) : null}

            {!featureGate?.canExportPdf && (
              <div className="rounded-md border border-warning/20 bg-warning/5 p-4 text-center space-y-2">
                <p className="text-xs text-warning">دانلود PDF و Word در نسخه پریمیوم فعال است.</p>
                <p className="text-xs text-(--text-muted)">
                  می‌توانید از خروجی HTML استفاده کنید یا از مرورگر چاپ کنید.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    trackUpgradeView();
                    setShowUpgradeModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-bold text-(--text-inverted) transition-all hover:opacity-90"
                >
                  🎯 خروجی بدون واترمارک
                </button>
              </div>
            )}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="tertiary" onClick={goBack} disabled={stepIndex === 0}>
          بازگشت
        </Button>
        {canGoNext ? (
          <Button onClick={goNext}>{step === 'preview' ? 'تأیید و دانلود' : 'مرحله بعد'}</Button>
        ) : null}
      </div>

      {showUpgradeModal ? (
        <UpgradeModal
          product="career"
          onClose={() => setShowUpgradeModal(false)}
          onUpgradeSuccess={() => {
            setShowUpgradeModal(false);
            window.location.reload();
          }}
        />
      ) : null}
    </div>
  );
}
