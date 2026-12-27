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
import type { VehicleData } from '@/lib/contract-vehicle/types';
import { paymentBalance } from '@/lib/contract-tools/field-values';
import { toPersianDigits } from '@/lib/contract-tools/civil-date';
import {
  DISCLAIMER,
  PRIVACY_TEXT,
  validateVehicle,
  vehicleDraftNotice,
} from '@/lib/contract-vehicle/types';
import { FEATURE_GATES } from '@/lib/contract-vehicle/schemas';
import { renderVehicleContract } from '@/lib/contract-vehicle/render';
import * as draftStorage from '@/lib/contract-vehicle/draft-storage';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/contract-vehicle/export';
import { PREMIUM_CLAUSES } from '@/lib/contract-vehicle/clauses';

const INITIAL_DATA: VehicleData = {
  sellerName: '',
  sellerNationalId: '',
  sellerPhone: '',
  sellerAddress: '',
  buyerName: '',
  buyerNationalId: '',
  buyerPhone: '',
  buyerAddress: '',
  vehicleMake: '',
  vehicleModel: '',
  vehicleYear: '',
  vehicleColor: '',
  plateNumber: '',
  chassisNumber: '',
  engineNumber: '',
  vehicleType: '',
  mileage: '',
  salePrice: '',
  advancePayment: '',
  paymentMethod: '',
  paymentDate: '',
  deliveryDate: '',
  vehicleCondition: '',
  insuranceStatus: '',
  inspectionStatus: '',
  templateId: 'standard',
  additionalClauses: [],
  description: '',
  witness1: '',
  witness2: '',
  sellerSignature: '',
  buyerSignature: '',
};

type Props = { isPremium?: boolean };

export default function VehicleSaleForm({ isPremium: premiumOverride = false }: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const [data, setData] = useState<VehicleData>(INITIAL_DATA);
  const draftWarning = vehicleDraftNotice(data);
  const balance = paymentBalance(data.salePrice, data.advancePayment ?? '');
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
  const restore = useCallback((saved: VehicleData, selected: string[]) => {
    setData(saved);
    setSelectedPremiumClauses(selected);

    setErrors([]);
    setActiveTab('form');
    setDisclaimerAccepted(false);
  }, []);

  const updateField = useCallback(
    <K extends keyof VehicleData>(field: K, value: VehicleData[K]) => {
      setData((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );
  const handleSubmit = useCallback(() => {
    const errs = validateVehicle(data);
    setErrors(errs);
    if (errs.length === 0) {
      setActiveTab('preview');
    }
  }, [data]);

  const html = useMemo(
    () =>
      renderVehicleContract(data, {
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
    product: 'vehicle-sale',
    filename: 'مبایعه‌نامه-خودرو',
    html,
    premium: isPremium,
    accepted: disclaimerAccepted,
    validate: () => validateVehicle(data),
    setErrors,
    pdf: downloadPdf,
    docx: downloadDocx,
  });

  const handleExportHtml = useCallback(() => {
    if (!html) {
      return;
    }
    trackExportClick('html');
    exportAsHtml(html, 'مبایعه‌نامه-خودرو.html');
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
    field: keyof VehicleData,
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
        <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">مبایعه‌نامه خودرو</h1>
        <p className="text-sm text-(--text-muted)">
          ساخت مبایعه‌نامه خرید و فروش خودرو حرفه‌ای — پردازش متن مبایعه‌نامه در مرورگر
        </p>
      </div>

      <ExportTerms product="vehicle-sale" />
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
                const errs = validateVehicle(data);
                setErrors(errs);
                if (errs.length > 0) {
                  return;
                }
              }
              setActiveTab(tab);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${activeTab === tab ? 'bg-primary text-(--text-inverted)' : 'text-(--text-muted) hover:text-(--text-primary)'}`}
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
          <p className="text-xs text-warning">نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد.</p>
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
              فروشنده
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('نام کامل', 'sellerName')}
              {renderField('کد ملی', 'sellerNationalId', '۱۲۳۴۵۶۷۸۹۰')}
              {renderField('تلفن', 'sellerPhone', '۰۹۱۲۱۲۳۴۵۶۷')}
            </div>
            {renderField('آدرس', 'sellerAddress')}
          </fieldset>

          <fieldset className="min-w-0 space-y-4">
            <legend className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              خریدار
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('نام کامل', 'buyerName')}
              {renderField('کد ملی', 'buyerNationalId', '۱۲۳۴۵۶۷۸۹۰')}
              {renderField('تلفن', 'buyerPhone', '۰۹۱۲۱۲۳۴۵۶۷')}
            </div>
            {renderField('آدرس', 'buyerAddress')}
          </fieldset>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              مشخصات خودرو
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('سازنده', 'vehicleMake', 'پراید، تیبا، سمند...')}
              {renderField('مدل', 'vehicleModel', '۱۳۱، SE، EF7...')}
              {renderField('سال ساخت', 'vehicleYear', '۱۴۰۰')}
              {renderField('رنگ', 'vehicleColor')}
              {renderField(
                'شماره پلاک',
                'plateNumber',
                data.vehicleType === 'موتورسیکلت' ? '۱۲۳ ۴۵۶۷۸' : '۱۲ ب ۳۴۵ ایران ۶۷',
              )}
              {renderField('شماره شاسی', 'chassisNumber')}
              {renderField('شماره موتور', 'engineNumber')}
              {renderField('کارکرد (کیلومتر)', 'mileage', '۵۰۰۰۰')}
            </div>
            <div className="space-y-1">
              <label className={labelClass}>نوع خودرو</label>
              <select
                value={data.vehicleType}
                onChange={(e) => updateField('vehicleType', e.target.value)}
                className={inputClass}
                aria-label="نوع خودرو"
              >
                <option value="">انتخاب کنید...</option>
                <option value="سواری">سواری</option>
                <option value="شاسی‌بلند">شاسی‌بلند</option>
                <option value="وانت">وانت</option>
                <option value="ون">ون</option>
                <option value="کامیون">کامیون</option>
                <option value="موتورسیکلت">موتورسیکلت</option>
              </select>
            </div>
            {renderField('وضعیت ظاهری', 'vehicleCondition', 'سالم، رنگ‌شدگی، خط و خش...')}
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              شرایط مالی
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('مبلغ فروش (تومان)', 'salePrice', '۵۰۰,۰۰۰,۰۰۰')}
              {renderField('پیش‌پرداخت (تومان)', 'advancePayment', 'اختیاری')}
              {balance && data.advancePayment?.trim() ? (
                <p role="status">مانده {toPersianDigits(balance.remaining)} تومان</p>
              ) : null}
              <div className="space-y-1">
                <label className={labelClass}>روش پرداخت</label>
                <select
                  value={data.paymentMethod}
                  onChange={(e) => updateField('paymentMethod', e.target.value)}
                  className={inputClass}
                  aria-label="روش پرداخت"
                >
                  <option value="">انتخاب کنید...</option>
                  <option value="نقدی">نقدی</option>
                  <option value="چک">چک</option>
                  <option value="کارت به کارت">کارت به کارت</option>
                  <option value="انتقال وجه">انتقال وجه</option>
                  <option value="ترکیبی">ترکیبی</option>
                </select>
              </div>
              <p className="text-sm text-(--text-secondary) md:col-span-2">
                تاریخ‌های پرداخت و تحویل را میلادی وارد کنید. خروجی به تاریخ شمسی است.
              </p>
              {renderField('تاریخ پرداخت', 'paymentDate', '', 'date')}
              {renderField('تاریخ تحویل', 'deliveryDate', '', 'date')}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              وضعیت
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {renderField('وضعیت بیمه', 'insuranceStatus', 'بیمه شخص ثالث تا...')}
              {renderField('وضعیت معاینه فنی', 'inspectionStatus', 'معاینه فنی تا...')}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              بندهای اضافی
            </h2>
            {draftWarning ? (
              <p
                role="status"
                className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm leading-7"
              >
                {draftWarning}
              </p>
            ) : null}
            {PREMIUM_CLAUSES.map((clause) => (
              <label key={clause.id} className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPremiumClauses.includes(clause.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedPremiumClauses((p) => [...p, clause.id]);
                    } else {
                      setSelectedPremiumClauses((p) => p.filter((id) => id !== clause.id));
                    }
                  }}
                  disabled={
                    !featureGate.canAddCustomClauses ||
                    (clause.id === 'late-delivery' && !data.deliveryDate.trim())
                  }
                  className="mt-1 h-4 w-4 rounded border-(--border-light) text-primary focus:ring-primary"
                  aria-label={clause.title}
                />
                <div>
                  <span className="text-sm font-medium text-(--text-primary)">{clause.title}</span>
                  {!featureGate.canAddCustomClauses && (
                    <span className="text-xs text-(--text-muted) mr-2">🔒 پریمیوم</span>
                  )}
                  <p className="text-xs text-(--text-muted)">{clause.text}</p>
                  {clause.id === 'late-delivery' && !data.deliveryDate.trim() && (
                    <p className="text-xs">این بند فقط با تعیین تاریخ تحویل در خروجی درج می‌شود.</p>
                  )}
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
            پیش‌نمایش مبایعه‌نامه
          </Button>
        </Card>
      )}

      {activeTab === 'preview' && (
        <Card className="p-3 sm:p-6 space-y-6">
          <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش مبایعه‌نامه</h2>
          <div className="rounded-md border border-(--border-light) overflow-hidden">
            <iframe
              srcDoc={html}
              className="w-full min-h-[600px] border-0"
              title="پیش‌نمایش مبایعه‌نامه"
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
          <h2 className="text-lg font-bold text-(--text-primary)">دانلود مبایعه‌نامه</h2>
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
        <UpgradeModal product="vehicle-sale" onClose={() => setShowUpgradeModal(false)} />
      ) : null}
    </ClientReadyForm>
  );
}
