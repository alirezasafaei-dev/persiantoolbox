'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui';
import Input from '@/shared/ui/Input';
import { normalizeIranianPostalCode } from '@/shared/utils/validation';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { useToast } from '@/shared/ui/toast-context';
import {
  convertPersianAddressToEnglish,
  applyAddressCorrections,
  type AddressCorrections,
  type AddressOutputMode,
  type PersianAddressInput,
} from '@/features/text-tools/address-fa-to-en';
import { trackAddressEvent } from '@/features/text-tools/address-fa-to-en/analytics';
import {
  trackAnalyticsEvent,
  ANALYTICS_EVENTS,
  captureAnalyticsConsent,
} from '@/shared/analytics/events';
import { useToolFunnel } from '@/shared/analytics/useToolFunnel';
import AddressSuccessCta from './AddressSuccessCta';
import AddressCorrection from './AddressCorrection';
import AddressFastInput from './AddressFastInput';
import AddressTemplates from './AddressTemplates';

type AddressFaToEnToolProps = {
  compact?: boolean;
};

const SUPPORT_EMAIL = 'alirezasafaeisystems@gmail.com';
const FUNNEL_METADATA = { tool_id: 'address-fa-to-en', category: 'text-tools' };

const initialForm: PersianAddressInput = {
  country: 'ایران',
  province: '',
  city: '',
  district: '',
  street: '',
  alley: '',
  plaqueNo: '',
  unit: '',
  floor: '',
  postalCode: '',
  landmark: '',
};

function nonEmpty(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function getModeLabel(mode: AddressOutputMode): string {
  return mode === 'strict-postal' ? 'حالت پستی دقیق' : 'حالت خوانا';
}

export default function AddressFaToEnTool({ compact = false }: AddressFaToEnToolProps) {
  const { showToast } = useToast();
  const [form, setForm] = useState<PersianAddressInput>(initialForm);
  const [mode, setMode] = useState<AddressOutputMode>('strict-postal');
  const [expectedOutput, setExpectedOutput] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [hasUsedOutput, setHasUsedOutput] = useState(false);
  const [corrections, setCorrections] = useState<{
    source: PersianAddressInput;
    fields: AddressCorrections;
  } | null>(null);
  const [showFastInput, setShowFastInput] = useState(false);
  const { start, complete } = useToolFunnel(FUNNEL_METADATA);
  const addressGeneratedRef = useRef(false);
  const outputCopyTrackedRef = useRef(false);

  const updateForm = (fields: Partial<PersianAddressInput>) => {
    const hasUserInput = Object.entries(fields).some(
      ([field, value]) => field !== 'country' && nonEmpty(value),
    );
    if (hasUserInput) {
      start();
    }
    setForm((prev) => ({ ...prev, ...fields }));
  };

  const postalCode = nonEmpty(form.postalCode)
    ? normalizeIranianPostalCode(form.postalCode ?? '')
    : '';
  const plaque = toEnglishDigits(form.plaqueNo).trim();
  const invalidPlaque = !!plaque && (!/^\d+$/.test(plaque) || !/[1-9]/.test(plaque));
  const canGenerate =
    !invalidPlaque &&
    nonEmpty(form.province) &&
    nonEmpty(form.city) &&
    nonEmpty(form.street) &&
    nonEmpty(form.plaqueNo);

  const output = useMemo(() => {
    if (!canGenerate || postalCode === null) {
      return null;
    }
    return applyAddressCorrections(
      convertPersianAddressToEnglish({ ...form, postalCode }, { mode }),
      corrections?.source === form ? corrections.fields : {},
    );
  }, [canGenerate, form, mode, corrections, postalCode]);

  useEffect(() => {
    if (output && !addressGeneratedRef.current) {
      addressGeneratedRef.current = true;
      trackAddressEvent('address_generated', { mode: output.mode });
      complete();
    }
  }, [output, complete]);

  const multiLineOutput = useMemo(() => {
    if (!output) {
      return '';
    }
    const { city, stateProvince, country, postalCode } = output;
    return [
      output.addressLine1,
      output.addressLine2,
      `${city}, ${stateProvince}`,
      `${country}${postalCode ? `, ${postalCode}` : ''}`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [output]);

  const mapQuery = encodeURIComponent(output?.singleLine ?? '');
  const neshanUrl = `https://neshan.org/maps/search/${mapQuery}`;
  const baladUrl = `https://balad.ir/?q=${mapQuery}`;

  const buildReportText = () => {
    if (!output) {
      return '';
    }
    const report = {
      tool: 'address-fa-to-en',
      createdAt: new Date().toISOString(),
      mode,
      input: form,
      generated: output,
      expectedOutput: expectedOutput.trim(),
      note: reportNote.trim(),
    };
    return JSON.stringify(report, null, 2);
  };

  const copyText = async (value: string, label: string) => {
    const text = value.trim();
    if (!text) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} کپی شد`, 'success');
      const isSingleLine = value === output?.singleLine;
      trackAddressEvent(isSingleLine ? 'address_copy_single_line' : 'address_copy_field', {
        fieldType: isSingleLine ? 'singleLine' : 'multiLine',
      });
      return true;
    } catch {
      showToast('کپی انجام نشد', 'error');
      return false;
    }
  };

  const copyOutput = async (value: string, label: string) => {
    const canCountCopy = captureAnalyticsConsent();
    const copied = await copyText(value, label);
    if (copied) {
      setHasUsedOutput(true);
    }
    if (copied && canCountCopy?.() && !outputCopyTrackedRef.current) {
      outputCopyTrackedRef.current = true;
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_OUTPUT_COPY, { tool_id: 'address-fa-to-en' });
    }
  };

  const submitReportByEmail = () => {
    if (!output) {
      return;
    }
    const body = buildReportText();
    if (!body.trim()) {
      showToast('گزارش خالی است', 'error');
      return;
    }

    const subject = encodeURIComponent('Address Tool Feedback - PersianToolbox');
    const encodedBody = encodeURIComponent(body);
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${encodedBody}`;
  };

  const handleFastInputParsed = (parsed: PersianAddressInput) => {
    updateForm(parsed);
    setShowFastInput(false);
    trackAddressEvent('fast_input_parsed');
  };

  const handleFieldCorrection = (key: string, corrected: string) => {
    setCorrections((prev) => ({
      source: form,
      fields: { ...(prev?.source === form ? prev.fields : {}), [key]: corrected },
    }));
    trackAddressEvent('field_corrected', { fieldType: key, confidence: 'manual' });
  };

  return (
    <Card className="p-5 md:p-6 space-y-5">
      <div>
        {compact ? (
          <div className="text-sm font-bold text-(--text-primary)">تبدیل آدرس فارسی به انگلیسی</div>
        ) : null}
        <div className="text-xs text-(--text-muted)">
          خروجی دقیق‌تر برای ارسال پستی، ثبت سفارش و بررسی روی نقشه‌های داخلی.
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-3">
        <div className="mb-2 text-xs font-semibold text-(--text-muted)">حالت خروجی</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'strict-postal' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('strict-postal')}
          >
            پستی دقیق
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'readable' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('readable')}
          >
            خوانا
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className={`btn btn-sm ${showFastInput ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setShowFastInput(!showFastInput)}
        >
          {showFastInput ? 'ورود فیلدی' : 'ورود سریع آدرس'}
        </button>
      </div>

      {showFastInput ? <AddressFastInput onParsed={handleFastInputParsed} /> : null}

      {!showFastInput && (
        <ClientReadyForm className="grid gap-4 md:grid-cols-2">
          <Input
            autoComplete="off"
            label="استان *"
            value={form.province}
            onChange={(e) => updateForm({ province: e.target.value })}
            placeholder="تهران"
            aria-label="استان"
          />
          <Input
            autoComplete="off"
            label="شهر *"
            value={form.city}
            onChange={(e) => updateForm({ city: e.target.value })}
            placeholder="تهران"
            aria-label="شهر"
          />
          <Input
            autoComplete="off"
            label="محله"
            value={form.district}
            onChange={(e) => updateForm({ district: e.target.value })}
            placeholder="ونک"
            aria-label="محله"
          />
          <Input
            autoComplete="off"
            label="خیابان *"
            value={form.street}
            onChange={(e) => updateForm({ street: e.target.value })}
            placeholder="خیابان ولیعصر"
            aria-label="خیابان"
          />
          <Input
            autoComplete="off"
            label="کوچه"
            value={form.alley}
            onChange={(e) => updateForm({ alley: e.target.value })}
            placeholder="کوچه ۲۳"
            aria-label="کوچه"
          />
          <Input
            autoComplete="off"
            label="پلاک *"
            value={form.plaqueNo}
            onChange={(e) => updateForm({ plaqueNo: e.target.value })}
            placeholder="12"
            inputMode="numeric"
            aria-label="پلاک"
            error={invalidPlaque ? 'پلاک باید یک عدد صحیح بزرگ‌تر از صفر باشد.' : undefined}
          />
          <Input
            autoComplete="off"
            label="واحد"
            value={form.unit}
            onChange={(e) => updateForm({ unit: e.target.value })}
            placeholder="5"
            inputMode="numeric"
            aria-label="واحد"
          />
          <Input
            autoComplete="off"
            label="طبقه"
            value={form.floor}
            onChange={(e) => updateForm({ floor: e.target.value })}
            placeholder="3"
            inputMode="numeric"
            aria-label="طبقه"
          />
          <Input
            autoComplete="off"
            label="کدپستی"
            value={form.postalCode}
            onChange={(e) => updateForm({ postalCode: e.target.value })}
            placeholder="1234567890"
            inputMode="numeric"
            aria-label="کدپستی"
            error={
              postalCode === null
                ? 'کد پستی باید ۱۰ رقم باشد. حرف و ۱۰ رقم یکسان پذیرفته نمی‌شود.'
                : undefined
            }
          />
          <Input
            autoComplete="off"
            label="نشانه تکمیلی"
            value={form.landmark}
            onChange={(e) => updateForm({ landmark: e.target.value })}
            placeholder="جنب بانک..."
            aria-label="نشانه تکمیلی"
          />
        </ClientReadyForm>
      )}

      {!canGenerate && (
        <p className="text-xs text-(--text-muted)">
          برای تولید خروجی، فیلدهای «استان»، «شهر»، «خیابان» و «پلاک» را کامل کنید.
        </p>
      )}

      {output ? (
        <div className="space-y-4">
          <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            <div className="text-xs font-semibold text-(--text-muted)">
              خروجی چندخطی ({getModeLabel(output.mode)})
            </div>
            <pre className="mt-2 whitespace-pre-wrap text-sm text-(--text-secondary)">
              {multiLineOutput}
            </pre>
          </div>
          <Input
            autoComplete="off"
            label="خروجی تک‌خطی"
            value={output.singleLine}
            readOnly
            aria-label="خروجی تک‌خطی"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyOutput(multiLineOutput, 'خروجی چندخطی')}
            >
              کپی چندخطی
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyOutput(output.singleLine, 'خروجی تک‌خطی')}
            >
              کپی تک‌خطی
            </button>
          </div>

          <AddressCorrection
            key={JSON.stringify(form)}
            fields={[
              {
                key: 'city',
                label: 'شهر',
                persian: form.city,
                english: output.city,
              },
              {
                key: 'stateProvince',
                label: 'استان',
                persian: form.province,
                english: output.stateProvince,
              },
              {
                key: 'country',
                label: 'کشور',
                persian: form.country || 'ایران',
                english: output.country,
              },
              {
                key: 'postalCode',
                label: 'کدپستی',
                persian: form.postalCode ?? '',
                english: output.postalCode,
              },
              {
                key: 'addressLine1',
                label: 'خط اول آدرس',
                persian: `${form.street} ${form.alley}`,
                english: output.addressLine1,
              },
              {
                key: 'addressLine2',
                label: 'خط دوم آدرس',
                persian: `${form.district} ${form.landmark}`,
                english: output.addressLine2,
              },
            ]}
            onCorrect={handleFieldCorrection}
          />

          <AddressTemplates output={output} persianInput={form} />

          <section className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-3">
            <h3 className="text-sm font-bold text-(--text-primary)">انتخاب و بررسی روی نقشه</h3>
            <p className="text-xs text-(--text-muted)">
              آدرس خروجی را مستقیما در نقشه‌های داخلی باز کنید، نقطه دقیق را انتخاب کنید و نتیجه
              نهایی را تایید کنید.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                href={neshanUrl}
              >
                باز کردن در نشان
              </a>
              <a
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                href={baladUrl}
              >
                باز کردن در بلد
              </a>
            </div>
          </section>

          <section className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-3">
            <h3 className="text-sm font-bold text-(--text-primary)">گزارش خطای تبدیل</h3>
            <p className="text-xs text-(--text-muted)">
              اگر املای خروجی دقیق نیست، خروجی پیشنهادی خود را ثبت کنید تا واژه‌نامه ابزار بهتر شود.
            </p>
            <Input
              autoComplete="off"
              label="خروجی پیشنهادی شما"
              value={expectedOutput}
              onChange={(e) => setExpectedOutput(e.target.value)}
              placeholder="مثال: Valiasr St, Vanak Sq, Tehran, Iran"
              aria-label="خروجی پیشنهادی شما"
            />
            <label className="block text-xs text-(--text-muted)" htmlFor="address-report-note">
              توضیح تکمیلی
            </label>
            <textarea
              autoComplete="off"
              id="address-report-note"
              className="w-full min-h-24 rounded-sm border border-(--border-light) bg-(--surface-2) px-3 py-2 text-sm text-(--text-primary) outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
              placeholder="مثلا: نام محله باید Vanak باشد، نه Vanek"
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              aria-label="توضیح تکمیلی"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText(buildReportText(), 'گزارش خطا')}
              >
                کپی گزارش خطا
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={submitReportByEmail}
              >
                ارسال گزارش به پشتیبانی
              </button>
            </div>
          </section>
        </div>
      ) : null}

      <AddressSuccessCta visible={hasUsedOutput && Boolean(output) ? true : false} />

      {!compact && (
        <p className="text-xs text-(--text-muted)">
          تبدیل بر پایه واژه‌نامه آدرس‌های ایرانی + قواعد transliteration انجام می‌شود؛ قبل از
          استفاده رسمی، خروجی را در نقشه یا مرجع پستی بررسی کنید.
        </p>
      )}
    </Card>
  );
}
