'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { focusPurchaseTrigger } from '@/components/features/pricing/PurchaseDialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Button } from '@/components/ui';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import ExportTerms from '@/components/features/pricing/ExportTerms';
import { useContractDownload } from '@/components/features/contract-tools/useContractDownload';
import ContractDraftActions from '@/components/features/contract-tools/ContractDraftActions';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import type { SalonData } from '@/lib/contract-salon/types';
import {
  activeSalary,
  salaryFields,
  DISCLAIMER,
  PRIVACY_TEXT,
  validateSalon,
} from '@/lib/contract-salon/types';
import { FEATURE_GATES } from '@/lib/contract-salon/schemas';
import { renderSalonContract } from '@/lib/contract-salon/render';
import * as draftStorage from '@/lib/contract-salon/draft-storage';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/contract-salon/export';
import { PREMIUM_CLAUSES } from '@/lib/contract-salon/clauses';

const INITIAL_DATA: SalonData = {
  salonName: '',
  salonOwnerName: '',
  salonOwnerNationalId: '',
  salonOwnerPhone: '',
  salonAddress: '',
  workerName: '',
  workerNationalId: '',
  workerPhone: '',
  workerAddress: '',
  serviceType: '',
  servicesOffered: '',
  startDate: '',
  endDate: '',
  workingHours: '',
  workingDays: '',
  salaryType: '',
  baseSalary: '',
  commissionPercent: '',
  paymentDay: '',
  paymentMethod: '',
  toolsProvided: '',
  toolsProvidedBy: '',
  uniformRequired: '',
  hygieneRules: '',
  clientPrivacy: '',
  nonCompete: '',
  trainingPeriod: '',
  terminationNotice: '',
  templateId: 'standard',
  additionalClauses: [],
  description: '',
  witness1: '',
  witness2: '',
  salonOwnerSignature: '',
  workerSignature: '',
};

type Props = {
  isPremium?: boolean;
};

export default function SalonContractForm({ isPremium: premiumOverride = false }: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const [data, setData] = useState<SalonData>(INITIAL_DATA);
  const salary = salaryFields(data.salaryType);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'form' | 'preview' | 'export'>('form');
  const [selectedPremiumClauses, setSelectedPremiumClauses] = useState<string[]>([]);
  const featureGate = isPremium ? FEATURE_GATES.premium : FEATURE_GATES.free;
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) {
      errorSummary.current?.focus();
    }
  }, [errors]);
  const restore = useCallback((saved: SalonData, selected: string[]) => {
    setData(activeSalary(saved));
    setSelectedPremiumClauses(selected);

    setErrors([]);
    setActiveTab('form');
    setDisclaimerAccepted(false);
  }, []);

  const updateField = useCallback(<K extends keyof SalonData>(field: K, value: SalonData[K]) => {
    setData((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleSubmit = useCallback(() => {
    const errs = validateSalon(data);
    setErrors(errs);
    if (errs.length === 0) {
      setActiveTab('preview');
    }
  }, [data]);

  const html = useMemo(
    () =>
      renderSalonContract(data, {
        watermark: featureGate.hasWatermark,
        selectedClauses: featureGate.canAddCustomClauses ? selectedPremiumClauses : [],
      }),
    [data, featureGate.hasWatermark, featureGate.canAddCustomClauses, selectedPremiumClauses],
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
    product: 'salon-contract',
    filename: 'قرارداد-سالن-زیبایی',
    html,
    premium: isPremium,
    accepted: disclaimerAccepted,
    validate: () => validateSalon(data),
    setErrors,
    pdf: downloadPdf,
    docx: downloadDocx,
  });

  const handleExportHtml = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('html');
    exportAsHtml(html, 'قرارداد-سالن-زیبایی.html');
  }, [html, trackExportClick]);

  const handlePrint = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('print');
    exportAsPrintableHtml(html);
  }, [html, trackExportClick]);

  const inputClass =
    'w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary';
  const labelClass = 'block text-sm font-medium text-(--text-primary) mb-1';

  const renderField = (
    label: string,
    field: keyof SalonData,
    placeholder?: string,
    type = 'text',
  ) => (
    <div className="space-y-1">
      <label className={labelClass}>{label}</label>
      <input
        type={type}
        value={String(data[field] ?? '')}
        onChange={(e) => updateField(field, e.target.value)}
        placeholder={placeholder ?? label}
        className={inputClass}
        aria-label={label}
      />
    </div>
  );

  return (
    <ClientReadyForm className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">
          قرارداد خدمات زیبایی
        </h1>
        <p className="text-sm text-(--text-muted)">
          ساخت قرارداد سالن زیبایی حرفه‌ای با بندهای حقوقی — پردازش متن قرارداد در مرورگر
        </p>
      </div>

      <ExportTerms product="salon-contract" />
      <div className="flex flex-wrap gap-2 border-b border-(--border-light) pb-2">
        {(['form', 'preview', 'export'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            disabled={isExporting}
            onClick={() => {
              if (tab === 'form') {
                setDisclaimerAccepted(false);
                setErrors([]);
                resetDownload();
              }
              if (tab === 'preview' || tab === 'export') {
                const errs = validateSalon(data);
                setErrors(errs);
                if (errs.length > 0) {
                  return;
                }
              }
              setActiveTab(tab);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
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
            نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد. برای حذف واترمارک ارتقا دهید.
          </p>
        </div>
      ) : null}

      <ContractDraftActions
        storage={draftStorage}
        initial={INITIAL_DATA}
        data={data}
        selected={selectedPremiumClauses}
        restore={restore}
        premium={isPremium}
        disabled={isExporting}
      />
      {activeTab === 'export' && (
        <div className="space-y-2 text-sm text-(--text-secondary)">
          {isExporting ? <p role="status">در حال آماده‌سازی فایل و بررسی اعتبار…</p> : null}
          {!isExporting && exportError ? (
            <p role="alert" className="text-danger">
              {exportError}
            </p>
          ) : null}
          {!isExporting && notice ? <p role="status">{notice}</p> : null}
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

      {activeTab === 'form' && (
        <Card className="p-3 sm:p-6 space-y-8">
          <fieldset className="min-w-0 space-y-4">
            <legend className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              اطلاعات سالن زیبایی
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('نام سالن', 'salonName', 'سالن زیبایی...')}
              {renderField('نام مالک', 'salonOwnerName')}
              {renderField('کد ملی مالک', 'salonOwnerNationalId', '۱۲۳۴۵۶۷۸۹۰')}
              {renderField('تلفن مالک', 'salonOwnerPhone', '۰۹۱۲۱۲۳۴۵۶۷')}
            </div>
            {renderField('آدرس سالن', 'salonAddress')}
          </fieldset>

          <fieldset className="min-w-0 space-y-4">
            <legend className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              اطلاعات کارمند/متخصص
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('نام کامل', 'workerName')}
              {renderField('کد ملی', 'workerNationalId', '۱۲۳۴۵۶۷۸۹۰')}
              {renderField('تلفن', 'workerPhone', '۰۹۱۲۱۲۳۴۵۶۷')}
            </div>
            {renderField('آدرس', 'workerAddress')}
          </fieldset>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              شرایط کاری
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <label className={labelClass}>نوع خدمات</label>
                <select
                  value={data.serviceType}
                  onChange={(e) => updateField('serviceType', e.target.value)}
                  className={inputClass}
                  aria-label="نوع خدمات"
                >
                  <option value="">انتخاب کنید...</option>
                  <option value="ناخن (مانیکور/پدیکور)">ناخن (مانیکور/پدیکور)</option>
                  <option value="شنیون و آرایش مو">شنیون و آرایش مو</option>
                  <option value="آرایش صورت">آرایش صورت</option>
                  <option value="اپیلاسیون و لیزر">اپیلاسیون و لیزر</option>
                  <option value="ماساژ و اسپا">ماساژ و اسپا</option>
                  <option value="رنگ و مش مو">رنگ و مش مو</option>
                  <option value="ابرو و ریمل">ابرو و ریمل</option>
                  <option value="خدمات ترکیبی">خدمات ترکیبی</option>
                </select>
              </div>
              <p className="text-sm text-(--text-secondary) md:col-span-2">
                تاریخ‌های شروع و پایان را میلادی وارد کنید. خروجی به تاریخ شمسی است.
              </p>
              {renderField('تاریخ شروع', 'startDate', '', 'date')}
              {renderField('تاریخ پایان', 'endDate', '', 'date')}
              {renderField('ساعت کاری', 'workingHours', '۸ صبح تا ۸ شب')}
              {renderField('روزهای کاری', 'workingDays', 'شنبه تا پنجشنبه')}
            </div>
            <div className="space-y-1">
              <label className={labelClass}>خدمات ارائه‌شده (اختیاری)</label>
              <textarea
                value={data.servicesOffered}
                onChange={(e) => updateField('servicesOffered', e.target.value)}
                placeholder="لیست خدمات..."
                rows={3}
                className={inputClass}
                aria-label="خدمات ارائه‌شده"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              شرایط مالی
            </h2>
            <p className="text-sm leading-7 text-(--text-secondary)">
              نوع پرداخت به‌تنهایی تعیین نمی‌کند که رابطه مشمول قانون کار است یا خیر. اگر رابطه
              مشمول قانون کار باشد، کارفرما مکلف به بیمه کردن کارگر و رعایت حقوق قانونی اوست.
            </p>
            <p className="text-xs text-(--text-muted)">
              با تغییر نوع حقوق، مبلغ یا درصدی که دیگر کاربرد ندارد پاک می‌شود.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <label className={labelClass}>نوع حقوق</label>
                <select
                  value={salary.type}
                  onChange={(e) => {
                    const salaryType = e.target.value;
                    setData((prev) => activeSalary({ ...prev, salaryType }));
                  }}
                  className={inputClass}
                  aria-label="نوع حقوق"
                >
                  <option value="">انتخاب کنید...</option>
                  <option value="حقوق ثابت">حقوق ثابت</option>
                  <option value="کمیسیون">کمیسیون (درصدی)</option>
                  <option value="ترکیبی (حقوق + کمیسیون)">ترکیبی (حقوق + کمیسیون)</option>
                </select>
              </div>
              {salary.base ? renderField('حقوق پایه (تومان)', 'baseSalary', '۵,۰۰۰,۰۰۰') : null}
              {salary.commission ? renderField('درصد کمیسیون', 'commissionPercent', '۲۰') : null}
              {renderField('روز پرداخت', 'paymentDay', 'پایان هر ماه')}
              {renderField('روش پرداخت', 'paymentMethod', 'نقدی / کارت به کارت')}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              تجهیزات و قوانین
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('تجهیزات ارائه‌شده', 'toolsProvided', 'ابزار، مواد مصرفی، لباس کار...')}
              <div className="space-y-1">
                <label className={labelClass}>تهیه‌کننده تجهیزات</label>
                <select
                  value={data.toolsProvidedBy}
                  onChange={(e) => updateField('toolsProvidedBy', e.target.value)}
                  className={inputClass}
                  aria-label="تهیه‌کننده تجهیزات"
                >
                  <option value="">انتخاب کنید...</option>
                  <option value="سالن">سالن</option>
                  <option value="کارمند">کارمند</option>
                  <option value="مشترک">مشترک</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className={labelClass}>قوانین بهداشتی</label>
              <textarea
                value={data.hygieneRules}
                onChange={(e) => updateField('hygieneRules', e.target.value)}
                placeholder="رعایت اصول بهداشتی..."
                rows={3}
                className={inputClass}
                aria-label="قوانین بهداشتی"
              />
            </div>
            <div className="space-y-1">
              <label className={labelClass}>حریم خصوصی مشتریان</label>
              <textarea
                value={data.clientPrivacy}
                onChange={(e) => updateField('clientPrivacy', e.target.value)}
                placeholder="حفظ اطلاعات مشتریان..."
                rows={2}
                className={inputClass}
                aria-label="حریم خصوصی مشتریان"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              بندهای اضافی
            </h2>
            {PREMIUM_CLAUSES.map((clause) => (
              <label key={clause.id} className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPremiumClauses.includes(clause.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedPremiumClauses((prev) => [...prev, clause.id]);
                    } else {
                      setSelectedPremiumClauses((prev) => prev.filter((id) => id !== clause.id));
                    }
                  }}
                  disabled={!featureGate.canAddCustomClauses}
                  className="mt-1 h-4 w-4 rounded border-(--border-light) text-primary focus:ring-primary"
                  aria-label={clause.title}
                />
                <div>
                  <span className="text-sm font-medium text-(--text-primary)">{clause.title}</span>
                  {!featureGate.canAddCustomClauses && (
                    <span className="text-xs text-(--text-muted) mr-2">🔒 پریمیوم</span>
                  )}
                  <p className="text-xs text-(--text-muted)">{clause.text}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              توضیحات و گواهان
            </h2>
            <div className="space-y-1">
              <label className={labelClass}>توضیحات اضافی</label>
              <textarea
                value={data.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="توضیحات..."
                rows={3}
                className={inputClass}
                aria-label="توضیحات اضافی"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('گواه اول', 'witness1')}
              {renderField('گواه دوم', 'witness2')}
            </div>
          </div>

          <Button onClick={handleSubmit} className="w-full">
            پیش‌نمایش قرارداد
          </Button>
        </Card>
      )}

      {activeTab === 'preview' && (
        <Card className="p-3 sm:p-6 space-y-6">
          <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش قرارداد</h2>
          <div className="rounded-md border border-(--border-light) overflow-hidden">
            <iframe
              srcDoc={html}
              className="w-full min-h-[600px] border-0"
              title="پیش‌نمایش قرارداد"
            />
          </div>
          <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
            <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
          </div>
          <Button onClick={() => setActiveTab('export')} className="w-full">
            رفتن به مرحله دانلود
          </Button>
        </Card>
      )}

      {activeTab === 'export' && (
        <Card className="p-3 sm:p-6 space-y-6">
          <h2 className="text-lg font-bold text-(--text-primary)">دانلود قرارداد</h2>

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
                <Button onClick={handleExportPdf} disabled={isExporting} variant="primary">
                  دانلود PDF
                </Button>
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
        </Card>
      )}

      {showUpgradeModal ? (
        <UpgradeModal product="salon-contract" onClose={() => setShowUpgradeModal(false)} />
      ) : null}
    </ClientReadyForm>
  );
}
