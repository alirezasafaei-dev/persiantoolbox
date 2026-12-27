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
import type { SaleAgreementData, SaleTemplateId } from '@/lib/contract-sale/types';
import { paymentBalance } from '@/lib/contract-tools/field-values';
import { getCurrentDate, toPersianDigits } from '@/lib/contract-tools/civil-date';
import {
  DISCLAIMER,
  PRIVACY_TEXT,
  saleWarnings,
  validateSaleAgreement,
} from '@/lib/contract-sale/types';
import { SALE_TEMPLATES, FEATURE_GATES } from '@/lib/contract-sale/schemas';
import { PREMIUM_CLAUSES, saleClauses } from '@/lib/contract-sale/clauses';
import { renderSaleAgreement } from '@/lib/contract-sale/render';
import * as draftStorage from '@/lib/contract-sale/draft-storage';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/contract-sale/export';

const INITIAL_DATA: SaleAgreementData = {
  sellerName: '',
  sellerNationalId: '',
  sellerPhone: '',
  sellerAddress: '',
  buyerName: '',
  buyerNationalId: '',
  buyerPhone: '',
  buyerAddress: '',
  propertyAddress: '',
  propertyParcelId: '',
  propertyArea: '',
  propertyDeedNo: '',
  propertyRegistryNo: '',
  salePrice: '',
  depositAmount: '',
  paymentMethod: '',
  deliveryDate: '',
  contractDate: '',
  possessionDate: '',
  templateId: 'standard',
  additionalClauses: [],
  description: '',
  signatureSeller: '',
  signatureBuyer: '',
};

function newAgreement() {
  return { ...INITIAL_DATA, contractDate: getCurrentDate() };
}

type Props = {
  isPremium?: boolean;
};

export default function SaleAgreementForm({ isPremium: premiumOverride = false }: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const [data, setData] = useState<SaleAgreementData>(INITIAL_DATA);
  const balance = paymentBalance(data.salePrice, data.depositAmount);
  const warnings = saleWarnings(data);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'form' | 'preview' | 'export'>('form');
  const [selectedPremiumClauses, setSelectedPremiumClauses] = useState<string[]>([]);
  const [customClauses, setCustomClauses] = useState<string[]>(['']);
  const featureGate = isPremium ? FEATURE_GATES.premium : FEATURE_GATES.free;
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) {
      errorSummary.current?.focus();
    }
  }, [errors]);
  const restore = useCallback((saved: SaleAgreementData, selected: string[]) => {
    setData(saved);
    setSelectedPremiumClauses(selected);
    setCustomClauses(saved.additionalClauses.length ? saved.additionalClauses : ['']);
    setErrors([]);
    setActiveTab('form');
    setDisclaimerAccepted(false);
  }, []);

  const updateField = useCallback(
    <K extends keyof SaleAgreementData>(field: K, value: SaleAgreementData[K]) => {
      setData((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const handleSubmit = useCallback(() => {
    const errs = validateSaleAgreement(data);
    const mergedData = { ...data, additionalClauses: customClauses.filter((c) => c.trim()) };
    setData(mergedData);
    setErrors(errs);
    if (errs.length === 0) {
      setActiveTab('preview');
    }
  }, [data, customClauses]);

  const html = useMemo(
    () =>
      renderSaleAgreement(
        { ...data, additionalClauses: customClauses.filter((c) => c.trim()) },
        {
          watermark: featureGate.hasWatermark,
          premiumClauses: featureGate.canAddCustomClauses ? selectedPremiumClauses : [],
        },
      ),
    [
      data,
      customClauses,
      featureGate.hasWatermark,
      featureGate.canAddCustomClauses,
      selectedPremiumClauses,
    ],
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
    product: 'sale-agreement',
    filename: 'مبایعه‌نامه-ملک',
    html,
    premium: isPremium,
    accepted: disclaimerAccepted,
    validate: () => validateSaleAgreement(data),
    setErrors,
    pdf: downloadPdf,
    docx: downloadDocx,
  });

  const handleExportHtml = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('html');
    exportAsHtml(html, 'مبایعه‌نامه-ملک.html');
  }, [html, trackExportClick]);

  const handlePrint = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('print');
    exportAsPrintableHtml(html);
  }, [html, trackExportClick]);

  const isTemplateLocked = (id: SaleTemplateId) => !featureGate.availableTemplates.includes(id);

  return (
    <ClientReadyForm className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">مبایعه‌نامه ملک</h1>
        <p className="text-sm text-(--text-muted)">
          ساخت مبایعه‌نامه ملک حرفه‌ای با بندهای حقوقی — پردازش متن مبایعه‌نامه در مرورگر
        </p>
      </div>

      <ExportTerms product="sale-agreement" />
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
                const errs = validateSaleAgreement(data);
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
            نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد. برای حذف واترمارک و قالب‌های بیشتر ارتقا
            دهید.
          </p>
        </div>
      ) : null}

      <ContractDraftActions
        storage={draftStorage}
        initial={INITIAL_DATA}
        createNew={newAgreement}
        data={{ ...data, additionalClauses: customClauses.filter((c) => c.trim()) }}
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

      <Card className="p-3 sm:p-6">
        {activeTab === 'form' && (
          <div className="space-y-6">
            <fieldset className="min-w-0 space-y-4">
              <legend className="text-lg font-bold text-(--text-primary)">فروشنده</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="نام و نام خانوادگی *"
                  value={data.sellerName}
                  onChange={(v) => updateField('sellerName', v)}
                />
                <FormField
                  label="کد ملی *"
                  value={data.sellerNationalId}
                  onChange={(v) => updateField('sellerNationalId', v)}
                />
                <FormField
                  label="تلفن *"
                  value={data.sellerPhone}
                  onChange={(v) => updateField('sellerPhone', v)}
                />
                <FormField
                  label="آدرس *"
                  value={data.sellerAddress}
                  onChange={(v) => updateField('sellerAddress', v)}
                />
              </div>
            </fieldset>

            <hr className="border-(--border-light)" />

            <fieldset className="min-w-0 space-y-4">
              <legend className="text-lg font-bold text-(--text-primary)">خریدار</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="نام و نام خانوادگی *"
                  value={data.buyerName}
                  onChange={(v) => updateField('buyerName', v)}
                />
                <FormField
                  label="کد ملی *"
                  value={data.buyerNationalId}
                  onChange={(v) => updateField('buyerNationalId', v)}
                />
                <FormField
                  label="تلفن *"
                  value={data.buyerPhone}
                  onChange={(v) => updateField('buyerPhone', v)}
                />
                <FormField
                  label="آدرس *"
                  value={data.buyerAddress}
                  onChange={(v) => updateField('buyerAddress', v)}
                />
              </div>
            </fieldset>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">مشخصات ملک</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <FormField
                    label="آدرس کامل ملک *"
                    value={data.propertyAddress}
                    onChange={(v) => updateField('propertyAddress', v)}
                  />
                </div>
                <FormField
                  label="پلاک ثبتی"
                  value={data.propertyParcelId ?? ''}
                  onChange={(v) => updateField('propertyParcelId', v)}
                />
                <FormField
                  label="متراژ (متر مربع) *"
                  value={data.propertyArea}
                  onChange={(v) => updateField('propertyArea', v)}
                />
                <FormField
                  label="شماره سند"
                  value={data.propertyDeedNo ?? ''}
                  onChange={(v) => updateField('propertyDeedNo', v)}
                />
                <FormField
                  label="شماره ثبت"
                  value={data.propertyRegistryNo ?? ''}
                  onChange={(v) => updateField('propertyRegistryNo', v)}
                />
              </div>
            </div>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">مبلغ و نحوه پرداخت</h2>
              {balance && data.depositAmount.trim() ? (
                <p role="status">مانده {toPersianDigits(balance.remaining)} ریال</p>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="قیمت کل (ریال) *"
                  value={data.salePrice}
                  onChange={(v) => updateField('salePrice', v)}
                />
                <FormField
                  label="مبلغ بیعانه (ریال) *"
                  value={data.depositAmount}
                  onChange={(v) => updateField('depositAmount', v)}
                />
                <div className="md:col-span-2">
                  <FormField
                    label="روش پرداخت *"
                    value={data.paymentMethod}
                    onChange={(v) => updateField('paymentMethod', v)}
                    placeholder="مثال: نقدی / چک / انتقال بانکی"
                  />
                </div>
              </div>
            </div>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">زمان‌بندی</h2>
              <p className="text-sm text-(--text-secondary)">
                تاریخ‌ها را میلادی وارد کنید. در پیش‌نمایش و خروجی، تاریخ شمسی نمایش داده می‌شود.
              </p>
              <div className="grid gap-4 md:grid-cols-3">
                <FormField
                  label="تاریخ قرارداد *"
                  type="date"
                  value={data.contractDate}
                  onChange={(v) => updateField('contractDate', v)}
                />
                <FormField
                  label="تاریخ تحویل *"
                  type="date"
                  value={data.deliveryDate}
                  onChange={(v) => updateField('deliveryDate', v)}
                />
                <FormField
                  label="تاریخ تصرف *"
                  type="date"
                  value={data.possessionDate}
                  onChange={(v) => updateField('possessionDate', v)}
                />
              </div>
            </div>

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              {warnings.length > 0 && (
                <div
                  role="status"
                  className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm leading-7"
                >
                  <strong>پیش از امضا بررسی کنید</strong>
                  {warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </div>
              )}
              <h2 className="text-lg font-bold text-(--text-primary)">قالب قرارداد</h2>
              <div className="grid gap-4 md:grid-cols-3">
                {SALE_TEMPLATES.map((tpl) => {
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
              <h2 className="text-lg font-bold text-(--text-primary)">بندهای قرارداد</h2>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-(--text-secondary)">بندهای استاندارد</h3>
                {saleClauses(balance?.paid ?? 0).map((clause) => (
                  <div key={clause.id} className="rounded-md bg-(--surface-2) p-3">
                    <p className="text-xs font-bold text-(--text-primary)">{clause.title}</p>
                    <p className="text-xs text-(--text-muted) mt-1">{clause.text}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-(--text-secondary)">
                  بندهای حرفه‌ای{' '}
                  {!featureGate.canAddCustomClauses && (
                    <span className="text-warning">(پریمیوم)</span>
                  )}
                </h3>
                {PREMIUM_CLAUSES.map((clause) => {
                  const canSelect = featureGate.canAddCustomClauses;
                  return (
                    <label
                      key={clause.id}
                      className={`flex items-start gap-3 cursor-pointer rounded-md border border-(--border-light) p-3 transition-all ${
                        selectedPremiumClauses.includes(clause.id)
                          ? 'border-primary bg-primary/5'
                          : ''
                      } ${!canSelect ? 'opacity-60' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedPremiumClauses.includes(clause.id)}
                        disabled={!canSelect}
                        onChange={(e) => {
                          if (!canSelect) {
                            setShowUpgradeModal(true);
                            return;
                          }
                          setSelectedPremiumClauses((prev) =>
                            e.target.checked
                              ? [...prev, clause.id]
                              : prev.filter((id) => id !== clause.id),
                          );
                        }}
                        className="mt-1 h-4 w-4 shrink-0"
                        aria-label={clause.title}
                      />
                      <div>
                        <p className="text-xs font-bold text-(--text-primary)">{clause.title}</p>
                        <p className="text-xs text-(--text-muted) mt-1">{clause.text}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {featureGate.canAddCustomClauses ? (
              <>
                <hr className="border-(--border-light)" />
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-(--text-primary)">شرایط اضافی (پریمیوم)</h2>
                  {customClauses.map((clause, idx) => (
                    <div key={idx} className="flex gap-2 items-start">
                      <textarea
                        value={clause}
                        onChange={(e) => {
                          const next = [...customClauses];
                          next[idx] = e.target.value;
                          setCustomClauses(next);
                        }}
                        placeholder={`شرط اضافی ${idx + 1}`}
                        rows={2}
                        aria-label={`شرط اضافی ${idx + 1}`}
                        className="flex-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary"
                      />
                      {customClauses.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomClauses(customClauses.filter((_, i) => i !== idx))
                          }
                          className="text-xs text-danger mt-2 shrink-0"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomClauses([...customClauses, ''])}
                    className="text-xs text-primary"
                  >
                    + افزودن شرط جدید
                  </button>
                </div>
              </>
            ) : null}

            <hr className="border-(--border-light)" />

            <div className="space-y-4">
              <h2 className="text-lg font-bold text-(--text-primary)">امضا</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <SignatureUpload
                  label="امضای فروشنده"
                  value={data.signatureSeller ?? ''}
                  disabled={!featureGate.canUseSignature}
                  onUpgrade={() => setShowUpgradeModal(true)}
                  onChange={(v) => updateField('signatureSeller', v)}
                />
                <SignatureUpload
                  label="امضای خریدار"
                  value={data.signatureBuyer ?? ''}
                  disabled={!featureGate.canUseSignature}
                  onUpgrade={() => setShowUpgradeModal(true)}
                  onChange={(v) => updateField('signatureBuyer', v)}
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
                aria-label="توضیحات اضافی"
                className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="rounded-md border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-4">
              <p className="text-xs text-info leading-6">{PRIVACY_TEXT}</p>
            </div>

            <div className="flex justify-center">
              <Button onClick={handleSubmit}>مشاهده پیش‌نمایش</Button>
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش مبایعه‌نامه</h2>
            <p className="text-sm text-(--text-muted)">
              قرارداد را بررسی کنید. قبل از دانلود، سلب مسئولیت را تأیید کنید.
            </p>
            <PreviewFrame html={html} />
            <div className="flex flex-wrap gap-3">
              <Button
                variant="tertiary"
                onClick={() => {
                  setActiveTab('form');
                  setDisclaimerAccepted(false);
                  resetDownload();
                }}
              >
                بازگشت به فرم
              </Button>
              <Button onClick={() => setActiveTab('export')}>تأیید و دانلود</Button>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">دانلود مبایعه‌نامه</h2>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={isExporting}
                checked={disclaimerAccepted}
                onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-(--border-light) text-primary"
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
          </div>
        )}
      </Card>

      {showUpgradeModal ? (
        <UpgradeModal product="sale-agreement" onClose={() => setShowUpgradeModal(false)} />
      ) : null}
    </ClientReadyForm>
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
  return (
    <div>
      <label className="block text-sm text-(--text-secondary) mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={label}
        className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2.5 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
      />
    </div>
  );
}

function SignatureUpload({
  label,
  value,
  disabled,
  onUpgrade,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onUpgrade: () => void;
  onChange: (v: string) => void;
}) {
  if (disabled) {
    return (
      <div>
        <label className="block text-sm text-(--text-secondary) mb-1">{label}</label>
        <div className="rounded-md bg-(--surface-2) p-3 text-center">
          <p className="text-xs text-(--text-muted)">افزودن امضا در نسخه پریمیوم</p>
          <button
            type="button"
            onClickCapture={focusPurchaseTrigger}
            onClick={onUpgrade}
            className="mt-1 text-xs text-primary underline"
          >
            ارتقا دهید
          </button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <label className="block text-sm text-(--text-secondary) mb-1">{label}</label>
      <input
        type="file"
        accept="image/*"
        aria-label="انتخاب تصویر"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => onChange(ev.target?.result as string);
            reader.readAsDataURL(file);
          }
        }}
        className="w-full text-sm text-(--text-muted) file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-primary file:text-(--text-inverted) file:text-xs file:cursor-pointer"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value ? <img src={value} alt={label} className="mt-2 max-h-12 object-contain" /> : null}
    </div>
  );
}

function PreviewFrame({ html }: { html: string }) {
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
        title="پیش‌نمایش مبایعه‌نامه"
        srcDoc={html}
        className="w-full border-0"
        style={{ minHeight: '500px' }}
        sandbox="allow-same-origin"
      />
    </div>
  );
}
