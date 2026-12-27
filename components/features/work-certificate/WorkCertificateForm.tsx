'use client';

import { focusPurchaseTrigger } from '@/components/features/pricing/PurchaseDialog';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Card, Button } from '@/components/ui';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import ExportTerms from '@/components/features/pricing/ExportTerms';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import { useContractDownload } from '@/components/features/contract-tools/useContractDownload';
import type { WorkCertificateData, CertificateTemplateId } from '@/lib/work-certificate/types';
import { DISCLAIMER, PRIVACY_TEXT, validateCertificate } from '@/lib/work-certificate/types';
import { CERTIFICATE_TEMPLATES, FEATURE_GATES } from '@/lib/work-certificate/schemas';
import { renderCertificate } from '@/lib/work-certificate/render';
import { documentStore, type WorkCertificateDraft } from '@/lib/work-certificate/draft-storage';
import type { DocumentIdentity } from '@/lib/document-draft-session';
import DocumentDraftControls from '@/components/features/DocumentDraftControls';
import { getCurrentDate } from '@/lib/contract-tools/civil-date';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/work-certificate/export';

const INITIAL_DATA: WorkCertificateData = {
  employeeName: '',
  nationalId: '',
  position: '',
  department: '',
  employerName: '',
  employerRegistrationNo: '',
  startDate: '',
  endDate: '',
  isCurrent: false,
  salary: '',
  reasonForLeaving: '',
  description: '',
  issuerName: '',
  issuerPosition: '',
  certificateDate: '',
  templateId: 'formal',
  logoDataUrl: '',
  signatureDataUrl: '',
};

type Props = {
  isPremium?: boolean;
};

export default function WorkCertificateForm({ isPremium: premiumOverride = false }: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const [data, setData] = useState<WorkCertificateData>(INITIAL_DATA);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'form' | 'preview' | 'export'>('form');

  const featureGate = isPremium ? FEATURE_GATES.premium : FEATURE_GATES.free;

  const availableTemplates = featureGate.availableTemplates;

  const [identity, setIdentity] = useState<DocumentIdentity | null>(null);
  const draftReady = identity !== null;
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) {
      errorSummary.current?.focus();
    }
  }, [errors]);

  const openDraft = useCallback((next: DocumentIdentity, saved?: WorkCertificateDraft) => {
    setIdentity(next);
    setData({ ...INITIAL_DATA, certificateDate: getCurrentDate(), ...saved?.data });

    setDisclaimerAccepted(false);
    setErrors([]);
    setActiveTab('form');
  }, []);

  const draft = useMemo(
    () =>
      identity
        ? {
            ...identity,
            documentType: 'work-certificate',
            data,
          }
        : null,
    [identity, data],
  );

  const updateField = useCallback(
    <K extends keyof WorkCertificateData>(field: K, value: WorkCertificateData[K]) => {
      setData((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const handleSubmit = useCallback(() => {
    const errs = validateCertificate(data);
    setErrors(errs);
    if (errs.length === 0) {
      setActiveTab('preview');
    }
  }, [data]);

  const html = useMemo(
    () =>
      renderCertificate(data, {
        watermark: featureGate.hasWatermark,
        templateId: data.templateId,
      }),
    [data, featureGate.hasWatermark],
  );

  const {
    isExporting,
    notice,
    exportError,
    resetDownload,
    handleExportPdf,
    handleExportDocx,
    trackExportClick,
    trackUpgradeView,
  } = useContractDownload({
    product: 'work-certificate',
    filename: 'گواهی-سابقه-کار',
    html,
    premium: isPremium,
    accepted: disclaimerAccepted,
    validate: () => validateCertificate(data),
    setErrors,
    pdf: downloadPdf,
    docx: downloadDocx,
  });

  const handleExportHtml = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('html');
    exportAsHtml(html, 'گواهی-سابقه-کار.html');
  }, [html, trackExportClick]);

  const handlePrint = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('print');
    exportAsPrintableHtml(html);
  }, [html, trackExportClick]);

  const isTemplateLocked = (id: CertificateTemplateId) => !availableTemplates.includes(id);

  return (
    <div className="space-y-8">
      <ExportTerms product="work-certificate" />
      <div className="flex gap-2 border-b border-(--border-light) pb-2">
        {(['form', 'preview', 'export'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            disabled={!draftReady || isExporting}
            onClick={() => {
              if (tab === 'form') {
                setDisclaimerAccepted(false);
                resetDownload();
                setErrors([]);
              }
              if (tab === 'preview' || tab === 'export') {
                const errs = validateCertificate(data);
                setErrors(errs);
                if (errs.length > 0) {
                  return;
                }
              }
              setActiveTab(tab);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors disabled:opacity-50 ${
              activeTab === tab
                ? 'bg-primary text-(--text-inverted)'
                : 'text-(--text-muted) hover:text-(--text-primary)'
            }`}
          >
            {(() => {
              if (tab === 'form') {
                return 'فرم اطلاعات';
              }
              if (tab === 'preview') {
                return 'پیش‌نمایش';
              }
              return 'دانلود';
            })()}
          </button>
        ))}
      </div>

      {featureGate.hasWatermark ? (
        <div className="rounded-md border border-warning/20 bg-warning/5 p-3 flex items-center gap-2">
          <span className="text-sm">⚠️</span>
          <p className="text-xs text-warning">
            نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد. برای حذف واترمارک و قالب‌های بیشتر ارتقا
            دهید.
          </p>
        </div>
      ) : null}

      {activeTab === 'export' && (
        <div className="space-y-2 text-sm text-(--text-secondary)">
          {isExporting ? <p role="status">در حال آماده‌سازی فایل…</p> : null}
          {exportError ? (
            <p role="alert" className="text-danger">
              {exportError}
            </p>
          ) : null}
          {notice ? <p role="status">{notice}</p> : null}
        </div>
      )}
      {errors.length > 0 && (
        <div
          ref={errorSummary}
          tabIndex={-1}
          className="rounded-md border border-danger/20 bg-danger/5 p-3"
        >
          {errors.map((e, i) => (
            <p key={i} className="text-xs text-danger" role="alert">
              {e}
            </p>
          ))}
        </div>
      )}

      <DocumentDraftControls
        type="work-certificate"
        draft={draft}
        store={documentStore}
        limit={featureGate.maxDrafts}
        onOpen={openDraft}
        disabled={isExporting}
        showList={activeTab === 'form'}
        describe={() => 'گواهی کار'}
      />
      {activeTab === 'form' && (
        <p className="text-sm text-(--text-secondary)">
          تاریخ‌های اشتغال و صدور گواهی را میلادی وارد کنید.
        </p>
      )}

      <Card className="p-6">
        {activeTab === 'form' && (
          <fieldset
            disabled={!draftReady}
            aria-busy={!draftReady}
            aria-label="فرم گواهی سابقه کار"
            className="min-w-0 space-y-6"
          >
            <fieldset className="min-w-0 space-y-4">
              <legend className="text-lg font-bold text-(--text-primary)">اطلاعات کارمند</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="نام و نام خانوادگی *"
                  value={data.employeeName}
                  onChange={(v) => updateField('employeeName', v)}
                  placeholder="مثال: علی محمدی"
                />
                <FormField
                  label="کد ملی"
                  value={data.nationalId ?? ''}
                  onChange={(v) => updateField('nationalId', v)}
                  placeholder="مثال: ۱۲۳۴۵۶۷۸۹۰"
                />
                <FormField
                  label="سمت شغلی *"
                  value={data.position}
                  onChange={(v) => updateField('position', v)}
                  placeholder="مثال: کارشناس فنی"
                />
                <FormField
                  label="واحد / دپارتمان"
                  value={data.department ?? ''}
                  onChange={(v) => updateField('department', v)}
                  placeholder="مثال: واحد فناوری اطلاعات"
                />
              </div>
            </fieldset>

            <hr className="border-(--border-light)" />

            <fieldset className="min-w-0 space-y-4">
              <legend className="text-lg font-bold text-(--text-primary)">اطلاعات کارفرما</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="نام شرکت / کارفرما *"
                  value={data.employerName}
                  onChange={(v) => updateField('employerName', v)}
                  placeholder="مثال: شرکت فناوری داده‌پرداز"
                />
                <FormField
                  label="شماره ثبت"
                  value={data.employerRegistrationNo ?? ''}
                  onChange={(v) => updateField('employerRegistrationNo', v)}
                  placeholder="مثال: ۱۲۳۴۵۶"
                />
              </div>
            </fieldset>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">مدت اشتغال</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="تاریخ شروع *"
                  type="date"
                  value={data.startDate}
                  onChange={(v) => updateField('startDate', v)}
                />
                <FormField
                  label={data.isCurrent ? 'تاریخ پایان' : 'تاریخ پایان *'}
                  type="date"
                  value={data.endDate ?? ''}
                  onChange={(v) => updateField('endDate', v)}
                  disabled={data.isCurrent}
                />
              </div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.isCurrent}
                  onChange={(e) => updateField('isCurrent', e.target.checked)}
                  className="h-4 w-4 rounded border-(--border-light) text-primary"
                  aria-label="هنوز مشغول به کار است"
                />
                <span className="text-sm text-(--text-primary)">هنوز مشغول به کار است</span>
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="آخرین حقوق (ریال)"
                  value={data.salary ?? ''}
                  onChange={(v) => updateField('salary', v)}
                  placeholder="مثال: ۵۰۰۰۰۰۰۰۰"
                />
                <FormField
                  label="علت خاتمه همکاری"
                  value={data.isCurrent ? '' : (data.reasonForLeaving ?? '')}
                  disabled={data.isCurrent}
                  onChange={(v) => updateField('reasonForLeaving', v)}
                  placeholder="مثال: اتمام قرارداد"
                />
              </div>
            </div>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">توضیحات</h2>
              <textarea
                value={data.description ?? ''}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="توضیحات اضافی (اختیاری)"
                rows={3}
                className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary"
                aria-label="توضیحات اضافی"
              />
            </div>

            <hr className="border-(--border-light)" />

            <fieldset className="min-w-0 space-y-4">
              <legend className="text-lg font-bold text-(--text-primary)">صادرکننده</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="نام صادرکننده *"
                  value={data.issuerName}
                  onChange={(v) => updateField('issuerName', v)}
                  placeholder="مثال: سارا احمدی"
                />
                <FormField
                  label="سمت صادرکننده *"
                  value={data.issuerPosition}
                  onChange={(v) => updateField('issuerPosition', v)}
                  placeholder="مثال: مدیر منابع انسانی"
                />
                <FormField
                  label="تاریخ صدور *"
                  type="date"
                  value={data.certificateDate}
                  onChange={(v) => updateField('certificateDate', v)}
                />
              </div>
            </fieldset>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">قالب گواهی</h2>
              <div className="grid gap-4 md:grid-cols-3">
                {CERTIFICATE_TEMPLATES.map((tpl) => {
                  const locked = isTemplateLocked(tpl.id);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClickCapture={locked ? focusPurchaseTrigger : undefined}
                      onClick={() => {
                        if (locked) {
                          setShowUpgradeModal(true);
                          return;
                        }
                        updateField('templateId', tpl.id);
                      }}
                      className={`relative rounded-md border-2 p-4 text-right transition-all ${
                        data.templateId === tpl.id
                          ? 'border-primary bg-primary/5'
                          : 'border-(--border-light) hover:border-primary/50'
                      } ${locked ? 'opacity-60' : ''}`}
                    >
                      {locked ? (
                        <span className="absolute top-2 left-2 text-xs text-warning">
                          🔒 پریمیوم
                        </span>
                      ) : null}
                      <h3 className="font-bold text-sm text-(--text-primary)">{tpl.title}</h3>
                      <p className="text-xs text-(--text-muted) mt-1">{tpl.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">لوگو و امضا (پریمیوم)</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm text-(--text-secondary) mb-1">لوگوی شرکت</label>
                  {featureGate.canUseLogo ? (
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="انتخاب تصویر لوگو"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) =>
                              updateField('logoDataUrl', ev.target?.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full text-sm text-(--text-muted) file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-primary file:text-(--text-inverted) file:text-xs file:cursor-pointer"
                      />
                      {data.logoDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={data.logoDataUrl}
                          alt="پیش‌نمایش گواهی"
                          className="mt-2 max-h-12 object-contain"
                        />
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-md bg-(--surface-2) p-3 text-center">
                      <p className="text-xs text-(--text-muted)">افزودن لوگو در نسخه پریمیوم</p>
                      <button
                        type="button"
                        onClickCapture={focusPurchaseTrigger}
                        onClick={() => setShowUpgradeModal(true)}
                        className="mt-1 text-xs text-primary underline"
                      >
                        ارتقا دهید
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm text-(--text-secondary) mb-1">
                    امضای صادرکننده
                  </label>
                  {featureGate.canUseSignature ? (
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="انتخاب تصویر امضا"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) =>
                              updateField('signatureDataUrl', ev.target?.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full text-sm text-(--text-muted) file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-primary file:text-(--text-inverted) file:text-xs file:cursor-pointer"
                      />
                      {data.signatureDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={data.signatureDataUrl}
                          alt="لوگوی شرکت"
                          className="mt-2 max-h-12 object-contain"
                        />
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-md bg-(--surface-2) p-3 text-center">
                      <p className="text-xs text-(--text-muted)">افزودن امضا در نسخه پریمیوم</p>
                      <button
                        type="button"
                        onClickCapture={focusPurchaseTrigger}
                        onClick={() => setShowUpgradeModal(true)}
                        className="mt-1 text-xs text-primary underline"
                      >
                        ارتقا دهید
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
            </div>

            <div className="flex justify-center">
              <Button onClick={handleSubmit}>مشاهده پیش‌نمایش</Button>
            </div>
          </fieldset>
        )}

        {activeTab === 'preview' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش گواهی</h2>
            <p className="text-sm text-(--text-muted)">
              گواهی را بررسی کنید. قبل از دانلود، سلب مسئولیت را تأیید کنید.
            </p>
            <PreviewFrame html={html} themeName={data.templateId} />
            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
            </div>
            <div className="flex gap-3">
              <Button variant="tertiary" onClick={() => setActiveTab('form')}>
                بازگشت به فرم
              </Button>
              <Button onClick={() => setActiveTab('export')}>تأیید و دانلود</Button>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">دانلود گواهی</h2>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={isExporting}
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
                {featureGate.canExportPdf ? (
                  <div className="space-y-2">
                    <Button onClick={handleExportPdf} disabled={isExporting} variant="primary">
                      {isExporting ? 'در حال ساخت PDF…' : 'دانلود PDF'}
                    </Button>
                  </div>
                ) : null}
                {featureGate.canExportDocx && isDocxAvailable() ? (
                  <Button onClick={handleExportDocx} disabled={isExporting} variant="primary">
                    دانلود Word
                  </Button>
                ) : null}
              </div>
            ) : null}

            {!featureGate.canExportPdf && (
              <div className="rounded-md border border-warning/20 bg-warning/5 p-4 text-center space-y-2">
                <p className="text-xs text-warning">دانلود PDF و Word در نسخه پریمیوم فعال است.</p>
                <p className="text-xs text-(--text-muted)">
                  می‌توانید از خروجی HTML استفاده کنید یا از مرورگر چاپ کنید.
                </p>
                <button
                  type="button"
                  onClickCapture={focusPurchaseTrigger}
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

      {showUpgradeModal ? (
        <UpgradeModal product="work-certificate" onClose={() => setShowUpgradeModal(false)} />
      ) : null}
    </div>
  );
}

function FormField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-(--text-secondary) mb-1">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2.5 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label={label}
      />
    </div>
  );
}

function PreviewFrame({ html, themeName }: { html: string; themeName: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-8 text-center">
        <p className="text-sm text-(--text-muted)">در حال بارگذاری پیش‌نمایش...</p>
      </div>
    );
  }

  return (
    <div
      className="rounded-md border border-(--border-light) overflow-hidden"
      style={{ maxHeight: '600px', overflowY: 'auto' }}
    >
      <iframe
        title={`پیش‌نمایش گواهی - ${themeName}`}
        srcDoc={html}
        className="w-full border-0"
        style={{ minHeight: '500px' }}
        sandbox="allow-same-origin"
      />
    </div>
  );
}
