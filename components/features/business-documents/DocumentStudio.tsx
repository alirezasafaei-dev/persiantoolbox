'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { Card, Button } from '@/components/ui';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import { useExportToken } from '@/shared/hooks/useExportToken';
import { useExportFunnel } from '@/shared/analytics/useExportFunnel';
import type {
  BusinessDocumentDraft,
  BusinessDocumentType,
  BusinessParty,
  BusinessLineItem,
} from '@/lib/business-documents/types';
import {
  DISCLAIMER,
  PRIVACY_TEXT,
  validateParty,
  validateItems,
} from '@/lib/business-documents/types';
import {
  calculateTotals,
  generateDocumentNumber,
  formatCurrency,
} from '@/lib/business-documents/calculations';
import { DOCUMENT_TYPES, FEATURE_GATES } from '@/lib/business-documents/schemas';
import * as draftStore from '@/lib/business-documents/draft-storage';
import {
  embeddedLogo,
  extraFields,
  totalLabel,
  validateDocumentSettings,
} from '@/lib/business-documents/details';
import { tehranToday } from '@/features/date-tools/days-until';
import { EXPORT_PRODUCT_CONFIG } from '@/lib/export-products';
import DocumentSteps from '@/components/features/DocumentSteps';
import DocumentDraftControls from '@/components/features/DocumentDraftControls';
import type { DocumentIdentity } from '@/lib/document-draft-session';
import {
  loadProfiles,
  saveProfile,
  deleteProfile,
  partyToProfile,
  profileToParty,
} from '@/lib/business-documents/profile-storage';
import {
  exportAsHtml,
  exportAsPrintableHtml,
  downloadPdf,
  downloadDocx,
  isDocxAvailable,
} from '@/lib/business-documents/export';
import { renderDocument } from '@/lib/business-documents/render';
import DocumentTypeSelector from './DocumentTypeSelector';
import PartyForm from './PartyForm';
import LineItemsEditor from './LineItemsEditor';
import DocumentPreview from './DocumentPreview';
import Link from 'next/link';

type Step =
  | 'type-select'
  | 'seller-info'
  | 'buyer-info'
  | 'items'
  | 'settings'
  | 'preview'
  | 'export';

const STEP_ORDER: Step[] = [
  'type-select',
  'seller-info',
  'buyer-info',
  'items',
  'settings',
  'preview',
  'export',
];

const STEP_LABELS: Record<Step, string> = {
  'type-select': 'انتخاب نوع سند',
  'seller-info': 'اطلاعات فروشنده',
  'buyer-info': 'اطلاعات خریدار',
  items: 'اقلام سند',
  settings: 'تنظیمات',
  preview: 'پیش‌نمایش',
  export: 'دانلود',
};

type Props = {
  initialDocumentType?: BusinessDocumentType;
  isPremium?: boolean;
};

function createEmptyParty(): BusinessParty {
  return {
    name: '',
    address: '',
    phone: '',
    email: '',
    nationalId: '',
    registrationNo: '',
    economicCode: '',
  };
}

function createEmptyItem(): BusinessLineItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    quantity: 1,
    unitPrice: 0,
    unit: 'عدد',
  };
}

export default function DocumentStudio({
  initialDocumentType,
  isPremium: premiumOverride = false,
}: Props) {
  const subscriptionStatus = useSubscriptionStatus();
  const isPremium = premiumOverride || subscriptionStatus.isPremium;
  const [step, setStep] = useState<Step>(() =>
    initialDocumentType ? 'seller-info' : 'type-select',
  );
  const [documentType, setDocumentType] = useState<BusinessDocumentType | null>(
    initialDocumentType ?? null,
  );
  const [documentNumber, setDocumentNumber] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [details, setDetails] = useState<
    Partial<Record<ReturnType<typeof extraFields>[number][0], string>>
  >({});
  const [seller, setSeller] = useState<BusinessParty>(createEmptyParty);
  const [buyer, setBuyer] = useState<BusinessParty>(createEmptyParty);
  const [items, setItems] = useState<BusinessLineItem[]>([createEmptyItem()]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [notes, setNotes] = useState('');
  const [footer, setFooter] = useState('');
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [identity, setIdentity] = useState<DocumentIdentity | null>(null);
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [validateNow, setValidateNow] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [profiles, setProfiles] = useState<ReturnType<typeof loadProfiles>>([]);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [readingLogo, setReadingLogo] = useState(false);
  const exportPending = useRef(false);
  const [exportBusy, setExportBusy] = useState(false);
  const { requestToken, confirmExport, cancelReservation } = useExportToken();
  const {
    trackExportClick,
    trackUpgradeView,
    trackTokenIssued,
    trackExportConfirm,
    trackExportCancel,
  } = useExportFunnel('business', 'document-studio', isPremium);

  const featureGate = documentType
    ? (() => {
        if (isPremium) {
          return FEATURE_GATES[documentType].premium;
        }
        return FEATURE_GATES[documentType].free;
      })()
    : null;

  const totals = useMemo(
    () => calculateTotals(items, discountPercent, taxPercent),
    [items, discountPercent, taxPercent],
  );

  const stepIndex = STEP_ORDER.indexOf(step);

  const sellerTitle = documentType === 'receipt' ? 'دریافت‌کننده' : 'فروشنده';
  const buyerTitle = documentType === 'receipt' ? 'پرداخت‌کننده' : 'خریدار';
  const stepLabels = {
    ...STEP_LABELS,
    'seller-info': `اطلاعات ${sellerTitle}`,
    'buyer-info': `اطلاعات ${buyerTitle}`,
  };
  const openDraft = useCallback(
    (next: DocumentIdentity, saved?: BusinessDocumentDraft) => {
      if (!documentType) {
        return;
      }
      setIdentity(next);
      setValidateNow(false);
      setProfiles(loadProfiles());
      setSelectedProfile('');
      setProfileMessage('');
      setSeller(saved?.seller ?? createEmptyParty());
      setBuyer(saved?.buyer ?? createEmptyParty());
      setItems(saved?.items.length ? saved.items : [createEmptyItem()]);
      setTaxPercent(saved?.taxPercent ?? 0);
      setDiscountPercent(saved?.discountPercent ?? 0);
      setNotes(saved?.notes ?? '');
      setFooter(saved?.footer ?? '');
      setDocumentNumber(saved?.documentNumber ?? generateDocumentNumber(documentType));
      setDocumentDate(saved?.documentDate ?? tehranToday());
      setDetails(
        Object.fromEntries(
          extraFields(documentType).map(([field]) => [field, saved?.[field] ?? '']),
        ),
      );
      setLogoDataUrl(embeddedLogo(saved?.logoDataUrl));
      setDisclaimerAccepted(false);
      setStepErrors(
        saved?.logoDataUrl && !embeddedLogo(saved.logoDataUrl)
          ? ['لوگوی قبلی قابل نمایش نیست. یک تصویر PNG یا JPEG انتخاب کنید.']
          : [],
      );
      setStep('seller-info');
    },
    [documentType],
  );

  const draft: BusinessDocumentDraft | null = useMemo(() => {
    if (!documentType || !identity) {
      return null;
    }
    return {
      ...identity,
      documentType,
      ...details,
      seller,
      buyer,
      items,
      templateId: documentType,
      ...(logoDataUrl ? { logoDataUrl } : {}),
      ...(notes ? { notes } : {}),
      ...(documentNumber ? { documentNumber } : {}),
      ...(documentDate ? { documentDate } : {}),
      ...(discountPercent ? { discountPercent } : {}),
      ...(taxPercent ? { taxPercent } : {}),
      ...(footer ? { footer } : {}),
    };
  }, [
    documentType,
    seller,
    buyer,
    items,
    notes,
    documentNumber,
    documentDate,
    discountPercent,
    taxPercent,
    footer,
    identity,
    details,
    logoDataUrl,
  ]);

  const handleTypeSelect = useCallback((type: BusinessDocumentType) => {
    setValidateNow(false);
    setDocumentType(type);
    setIdentity(null);
    setStepErrors([]);
  }, []);

  const validateCurrentStep = useCallback((): string[] => {
    switch (step) {
      case 'seller-info':
        return validateParty(seller, sellerTitle);
      case 'buyer-info':
        return validateParty(buyer, buyerTitle);
      case 'items':
        return validateItems(items, discountPercent, taxPercent);
      case 'settings':
        return draft ? validateDocumentSettings(draft) : ['اطلاعات سند تکمیل نشده است.'];
      case 'type-select':
        return documentType ? [] : ['نوع سند را انتخاب کنید.'];
      default:
        return [];
    }
  }, [
    step,
    seller,
    buyer,
    items,
    discountPercent,
    taxPercent,
    draft,
    documentType,
    sellerTitle,
    buyerTitle,
  ]);

  const displayedErrors = validateNow ? validateCurrentStep() : stepErrors;
  const goNext = useCallback(() => {
    const errors = validateCurrentStep();
    setStepErrors([]);
    setValidateNow(errors.length > 0);
    if (errors.length) {
      return;
    }
    const idx = STEP_ORDER.indexOf(step);
    if (idx < STEP_ORDER.length - 1) {
      setStep(STEP_ORDER[idx + 1] as (typeof STEP_ORDER)[number]);
    }
  }, [step, validateCurrentStep]);

  const goBack = useCallback(() => {
    setValidateNow(false);
    setDisclaimerAccepted(false);
    setStepErrors([]);
    const idx = STEP_ORDER.indexOf(step);
    if (idx === 1) {
      setIdentity(null);
    }
    if (idx > 0) {
      setStep(STEP_ORDER[idx - 1] as (typeof STEP_ORDER)[number]);
    }
  }, [step]);

  const handleExportHtml = useCallback(() => {
    if (!draft) {
      return;
    }
    trackExportClick('html');
    const html = renderDocument(draft, totals, {
      watermark: featureGate?.hasWatermark ?? true,
      rtl: true,
    });
    exportAsHtml(html, `${documentNumber}.html`);
  }, [draft, totals, featureGate, documentNumber, trackExportClick]);

  const handlePrint = useCallback(() => {
    if (!draft) {
      return;
    }
    trackExportClick('print');
    const html = renderDocument(draft, totals, {
      watermark: featureGate?.hasWatermark ?? true,
      rtl: true,
    });
    exportAsPrintableHtml(html);
  }, [draft, totals, featureGate, trackExportClick]);

  const handlePaidExport = async (format: 'pdf' | 'docx') => {
    if (
      !draft ||
      exportPending.current ||
      !disclaimerAccepted ||
      !(format === 'pdf' ? featureGate?.canExportPdf : featureGate?.canExportDocx)
    ) {
      return;
    }
    exportPending.current = true;
    setExportBusy(true);
    setStepErrors([]);
    const unconfirmed =
      'دانلود آغاز شد، اما تأیید اعتبار کامل نشد. پیش از تلاش دوباره وضعیت اعتبار را در حساب بررسی کنید.';
    let delivered = false;
    try {
      trackExportClick(format);
      const result = await requestToken('business');
      if (!result) {
        trackTokenIssued(format, 'error');
        setStepErrors(['مجوز خروجی دریافت نشد. وضعیت ورود، اشتراک و اعتبار حساب را بررسی کنید.']);
        return;
      }
      trackTokenIssued(format, 'success');
      try {
        if (format === 'pdf') {
          await downloadPdf(draft, totals, `${documentNumber}.pdf`);
        } else {
          await downloadDocx(draft, totals, `${documentNumber}.docx`);
        }
        delivered = true;
      } catch {
        const cancelled = result.reservationId && (await cancelReservation(result.reservationId));
        if (cancelled) {
          trackExportCancel(format);
        }
        setStepErrors([
          cancelled
            ? 'ساخت فایل ناموفق بود. رزرو اعتبار لغو شد.'
            : 'ساخت فایل ناموفق بود. وضعیت اعتبار را در حساب بررسی کنید.',
        ]);
        return;
      }
      if (result.reservationId) {
        if (await confirmExport(result.reservationId)) {
          trackExportConfirm(format);
        } else {
          setStepErrors([unconfirmed]);
        }
      }
    } catch {
      setStepErrors([
        delivered ? unconfirmed : 'دریافت خروجی ناموفق بود. وضعیت اعتبار را در حساب بررسی کنید.',
      ]);
    } finally {
      exportPending.current = false;
      setExportBusy(false);
    }
  };

  const canGoNext = step !== 'export';

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">
            {documentType
              ? (DOCUMENT_TYPES.find((t) => t.id === documentType)?.title ?? 'فاکتورساز و رسیدساز')
              : 'فاکتورساز و رسیدساز'}
          </h1>
        </div>
        <p className="text-sm text-(--text-muted)">
          چاپ و HTML با واترمارک رایگان است. دانلود مستقیم PDF و Word با اشتراک یا اعتبار انجام
          می‌شود. در حالت اعتباری هزینه خروجی این ابزار{' '}
          {EXPORT_PRODUCT_CONFIG.business.cleanExportCredits.toLocaleString('fa-IR')} اعتبار است.
        </p>
      </div>

      <DocumentSteps labels={STEP_ORDER.map((s) => stepLabels[s])} current={stepIndex} />

      {featureGate?.hasWatermark && step !== 'type-select' ? (
        <div className="rounded-md border border-warning/20 bg-warning/5 p-3 flex items-center gap-2">
          <span className="text-sm">⚠️</span>
          <p className="text-xs text-warning">
            نسخه رایگان — واترمارک روی خروجی قرار می‌گیرد. برای حذف واترمارک ارتقا دهید.
          </p>
        </div>
      ) : null}

      <Card className="p-4 sm:p-6">
        {displayedErrors.length > 0 && (
          <div className="mb-4 rounded-md border border-danger/20 bg-danger/5 p-3">
            {displayedErrors.map((e, i) => (
              <p key={i} className="text-xs text-danger" role="alert">
                {e}
              </p>
            ))}
          </div>
        )}

        {documentType && step !== 'type-select' ? (
          <DocumentDraftControls<BusinessDocumentDraft>
            key={documentType}
            type={documentType}
            store={draftStore}
            draft={draft}
            limit={featureGate?.maxDrafts ?? 3}
            onOpen={openDraft}
            disabled={exportBusy || readingLogo}
            showList={step === 'seller-info'}
            describe={(row) =>
              row.documentNumber?.trim() ? row.documentNumber : row.seller.name || 'بدون شماره'
            }
          />
        ) : null}

        {step === 'type-select' && (
          <DocumentTypeSelector selected={documentType} onSelect={handleTypeSelect} />
        )}

        {step === 'seller-info' && draft ? (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">اطلاعات {sellerTitle}</h2>

            {profiles.length > 0 && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-(--text-primary)">
                  پروفایل ذخیره‌شده
                </label>
                <select
                  onChange={(e) => {
                    setSelectedProfile(e.target.value);
                    const profile = profiles.find((p) => p.id === e.target.value);
                    if (profile) {
                      setSeller(profileToParty(profile));
                      setLogoDataUrl(embeddedLogo(profile.logoDataUrl));
                    }
                  }}
                  disabled={readingLogo}
                  value={selectedProfile}
                  className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary"
                  aria-label="پروفایل ذخیره‌شده"
                >
                  <option value="">انتخاب پروفایل...</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {selectedProfile ? (
                  <button
                    type="button"
                    className="text-xs text-danger"
                    onClick={() => {
                      if (deleteProfile(selectedProfile)) {
                        setSelectedProfile('');
                        setProfiles(loadProfiles());
                        setProfileMessage('پروفایل حذف شد. اطلاعات داخل سند فعلی تغییری نکرد.');
                      } else {
                        setProfileMessage('حذف پروفایل انجام نشد.');
                      }
                    }}
                  >
                    حذف پروفایل ذخیره‌شده
                  </button>
                ) : null}
              </div>
            )}

            <PartyForm
              label="فروشنده"
              title={sellerTitle}
              party={seller}
              errors={[]}
              onChange={setSeller}
            />

            <div className="space-y-2">
              <label className="block text-sm font-medium text-(--text-primary)">
                لوگو (اختیاری)
              </label>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg"
                aria-label="انتخاب تصویر لوگو"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) {
                    return;
                  }
                  e.target.value = '';
                  if (
                    file.size > 2 * 1024 * 1024 ||
                    !['image/png', 'image/jpeg'].includes(file.type)
                  ) {
                    setStepErrors(['لوگو باید PNG یا JPEG و حداکثر ۲ مگابایت باشد.']);
                    return;
                  }
                  setReadingLogo(true);
                  const reader = new FileReader();
                  const fail = () => {
                    setReadingLogo(false);
                    setStepErrors(['تصویر لوگو قابل خواندن نیست.']);
                  };
                  reader.onerror = fail;
                  reader.onabort = fail;
                  reader.onload = async () => {
                    const url = embeddedLogo(String(reader.result));
                    if (!url) {
                      return fail();
                    }
                    try {
                      const image = new Image();
                      image.src = url;
                      await image.decode();
                      if (image.naturalWidth * image.naturalHeight > 16000000) {
                        return fail();
                      }
                      setReadingLogo(false);
                      setLogoDataUrl(url);
                      setStepErrors([]);
                    } catch {
                      fail();
                    }
                  };
                  try {
                    reader.readAsDataURL(file);
                  } catch {
                    fail();
                  }
                }}
                className="hidden"
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={readingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="text-xs text-primary hover:underline"
                >
                  {logoDataUrl ? 'تغییر لوگو' : 'افزودن لوگو'}
                </button>
                {logoDataUrl ? (
                  <button
                    type="button"
                    disabled={readingLogo}
                    onClick={() => setLogoDataUrl(undefined)}
                    className="text-xs text-danger hover:underline"
                  >
                    حذف لوگو
                  </button>
                ) : null}
              </div>
              {readingLogo ? <p role="status">در حال بررسی لوگو…</p> : null}
              {logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoDataUrl}
                  alt="پیش‌نمایش سند"
                  className="h-16 w-16 object-contain rounded border border-(--border-light)"
                />
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                const errors = validateParty(seller, sellerTitle);
                if (errors.length) {
                  setStepErrors(errors);
                  return;
                }
                if (readingLogo) {
                  return;
                }
                const profile = partyToProfile(seller, logoDataUrl);
                if (saveProfile(profile)) {
                  setProfiles(loadProfiles());
                  setSelectedProfile(profile.id);
                  setProfileMessage('پروفایل روی این دستگاه ذخیره شد.');
                } else {
                  setProfileMessage('ذخیره پروفایل انجام نشد.');
                }
              }}
              className="text-xs font-bold text-primary hover:underline"
            >
              ذخیره به‌عنوان پروفایل روی این دستگاه
            </button>
            {profileMessage ? (
              <p role="status" className="text-sm text-(--text-secondary)">
                {profileMessage}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 'buyer-info' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">اطلاعات {buyerTitle}</h2>
            <PartyForm
              label="خریدار"
              title={buyerTitle}
              party={buyer}
              errors={[]}
              onChange={setBuyer}
            />
          </div>
        )}

        {step === 'items' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">اقلام سند</h2>
            <LineItemsEditor
              amountLabel={totalLabel(documentType ?? 'invoice')}
              items={items}
              discountPercent={discountPercent}
              taxPercent={taxPercent}
              errors={[]}
              onUpdate={setItems}
              onDiscountChange={setDiscountPercent}
              onTaxChange={setTaxPercent}
            />
          </div>
        )}

        {step === 'settings' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">تنظیمات سند</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="doc-number"
                  className="block text-sm font-medium text-(--text-primary)"
                >
                  شماره سند
                </label>
                <input
                  id="doc-number"
                  type="text"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary"
                  aria-label="شماره سند"
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="doc-date"
                  className="block text-sm font-medium text-(--text-primary)"
                >
                  تاریخ سند
                </label>
                <input
                  id="doc-date"
                  type="date"
                  value={documentDate}
                  onChange={(e) => setDocumentDate(e.target.value)}
                  className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary"
                  aria-label="تاریخ سند"
                />
              </div>
              {documentType
                ? extraFields(documentType).map(([field, label]) => (
                    <div key={field} className="min-w-0 space-y-2">
                      <label
                        htmlFor={`doc-${field}`}
                        className="block text-sm font-medium text-(--text-primary)"
                      >
                        {label}
                      </label>
                      <input
                        id={`doc-${field}`}
                        type={field === 'validUntil' ? 'date' : 'text'}
                        dir="auto"
                        value={details[field] ?? ''}
                        onChange={(event) =>
                          setDetails({ ...details, [field]: event.target.value })
                        }
                        className="min-w-0 w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary)"
                      />
                    </div>
                  ))
                : null}
            </div>
            <div className="space-y-2">
              <label
                htmlFor="doc-notes"
                className="block text-sm font-medium text-(--text-primary)"
              >
                توضیحات
              </label>
              <textarea
                id="doc-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="توضیحات اختیاری"
                rows={3}
                className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary resize-none"
                aria-label="توضیحات"
              />
            </div>
            <div className="space-y-2">
              <label
                htmlFor="doc-footer"
                className="block text-sm font-medium text-(--text-primary)"
              >
                پاورقی
              </label>
              <input
                id="doc-footer"
                type="text"
                value={footer}
                onChange={(e) => setFooter(e.target.value)}
                placeholder="متن پاورقی اختیاری"
                className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary"
                aria-label="پاورقی"
              />
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-2">
              <div className="flex justify-between text-sm text-(--text-secondary)">
                <span>جمع کل</span>
                <span>{formatCurrency(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-sm text-danger">
                  <span>تخفیف</span>
                  <span>-{formatCurrency(totals.discountAmount)}</span>
                </div>
              )}
              {totals.taxAmount > 0 && (
                <div className="flex justify-between text-sm text-(--text-secondary)">
                  <span>مالیات</span>
                  <span>{formatCurrency(totals.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-(--text-primary) border-t border-(--border-light) pt-2">
                <span>{totalLabel(documentType ?? 'invoice')}</span>
                <span>{formatCurrency(totals.grandTotal)}</span>
              </div>
            </div>
          </div>
        )}

        {step === 'preview' && draft ? (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">پیش‌نمایش سند</h2>
            <p className="text-sm text-(--text-muted)">
              سند را بررسی کنید. قبل از دانلود، سلب مسئولیت را تأیید کنید.
            </p>
            <DocumentPreview
              draft={draft}
              totals={totals}
              showWatermark={featureGate?.hasWatermark ?? true}
            />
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
                  <>
                    <Button
                      onClick={() => handlePaidExport('pdf')}
                      disabled={exportBusy}
                      variant="primary"
                    >
                      دانلود PDF
                    </Button>
                    <p className="text-xs text-(--text-muted) col-span-full md:col-span-2">
                      فایل PDF روی دستگاه شما ساخته و دانلود می‌شود.
                    </p>
                  </>
                ) : null}
                {featureGate?.canExportDocx && isDocxAvailable() ? (
                  <Button
                    onClick={() => handlePaidExport('docx')}
                    disabled={exportBusy}
                    variant="primary"
                  >
                    دانلود Word
                  </Button>
                ) : null}
              </div>
            ) : null}

            {!featureGate?.canExportPdf && (
              <div className="rounded-md border border-warning/20 bg-warning/5 p-4 text-center space-y-2">
                <p className="text-xs text-warning">
                  دانلود مستقیم PDF و Word به اعتبار یا اشتراک نیاز دارد.
                </p>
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
        <Button
          variant="tertiary"
          onClick={goBack}
          disabled={exportBusy || readingLogo || stepIndex === 0}
        >
          بازگشت
        </Button>
        {canGoNext ? (
          <Button
            onClick={goNext}
            disabled={exportBusy || readingLogo || (step !== 'type-select' && !draft)}
          >
            {step === 'preview' ? 'تأیید و دانلود' : 'مرحله بعد'}
          </Button>
        ) : null}
      </div>

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 text-center space-y-2">
        <p className="text-xs text-(--text-muted) leading-5">{DISCLAIMER}</p>
        <Link href="/business-tools" className="text-xs text-primary hover:underline">
          بازگشت به صفحه اسناد کسب‌وکار
        </Link>
      </div>

      {showUpgradeModal ? (
        <UpgradeModal
          product="business"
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
