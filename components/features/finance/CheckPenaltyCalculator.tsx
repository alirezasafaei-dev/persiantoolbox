'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { Card } from '@/components/ui';
import FinancialTransparencyBox from '@/components/finance/FinancialTransparencyBox';
import { formatMoneyFa, toEnglishDigits } from '@/shared/utils';
import ShareResult from '@/components/ui/ShareResult';
import { trackAnalyticsEvent, ANALYTICS_EVENTS } from '@/shared/analytics/events';

type Result = {
  principal: number;
  penalty: number;
  total: number;
  ratio: number;
};

const CPI_INDEXES: Record<number, number> = {
  1390: 69.7,
  1391: 81.8,
  1392: 100.0,
  1393: 121.8,
  1394: 139.4,
  1395: 157.0,
  1396: 181.5,
  1397: 235.2,
  1398: 293.9,
  1399: 331.2,
  1400: 408.8,
  1401: 510.6,
  1402: 675.8,
  1403: 892.4,
  1404: 1085.7,
  1405: 1280.0,
};

function parsePositiveDecimal(input: string): number | null {
  const normalized = toEnglishDigits(input).trim();
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(normalized)) {
    return null;
  }

  const value = Number(normalized.replaceAll(',', ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function calculate(
  principal: number,
  dueDateIndex: number,
  paymentDateIndex: number,
): Result | null {
  if (principal <= 0 || dueDateIndex <= 0 || paymentDateIndex <= 0) {
    return null;
  }
  const ratio = paymentDateIndex / dueDateIndex;
  const total = principal * ratio;
  if (!Number.isFinite(ratio) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  const penalty = total - principal;
  return { principal, penalty, total, ratio };
}

export default function CheckPenaltyCalculator() {
  const [principal, setPrincipal] = useState('');
  const [dueYear, setDueYear] = useState('1400');
  const [dueIndexManual, setDueIndexManual] = useState('');
  const [payYear, setPayYear] = useState('1405');
  const [payIndexManual, setPayIndexManual] = useState('');
  const [useManualIndex, setUseManualIndex] = useState(false);

  const dueIndex = useManualIndex
    ? parsePositiveDecimal(dueIndexManual)
    : CPI_INDEXES[Number(dueYear)];
  const payIndex = useManualIndex
    ? parsePositiveDecimal(payIndexManual)
    : CPI_INDEXES[Number(payYear)];
  const principalNum = parsePositiveDecimal(principal);
  const invalidPrincipal = Boolean(principal.trim()) && principalNum === null;
  const invalidDueIndex = useManualIndex && Boolean(dueIndexManual.trim()) && dueIndex === null;
  const invalidPayIndex = useManualIndex && Boolean(payIndexManual.trim()) && payIndex === null;

  const result = useMemo(
    () => calculate(principalNum ?? 0, dueIndex ?? 0, payIndex ?? 0),
    [principalNum, dueIndex, payIndex],
  );

  const completedRef = useRef(false);
  useEffect(() => {
    if (result && !completedRef.current) {
      completedRef.current = true;
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, {
        tool_id: 'check-penalty',
        category: 'finance',
      });
    }
  }, [result]);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            محاسبه خسارت تأخیر تأدیه چک
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            محاسبه خسارت بر اساس شاخص CPI بانک مرکزی طبق ماده ۵۲۲ قانون آیین دادرسی مدنی
          </p>
          <div className="flex flex-wrap gap-3 text-sm text-(--text-muted)">
            <span className="rounded-full border border-(--border-light) px-3 py-1">
              ماده ۵۲۲ قانون آیین دادرسی مدنی
            </span>
            <span className="rounded-full border border-(--border-light) px-3 py-1">
              شاخص CPI بانک مرکزی
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">اطلاعات چک</h2>
          <div className="space-y-3">
            <div>
              <label htmlFor="cp-principal" className="text-sm text-(--text-muted)">
                مبلغ اصلی چک (تومان)
              </label>
              <input
                id="cp-principal"
                type="text"
                inputMode="decimal"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="مثال: ۵۰۰,۰۰۰,۰۰۰"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="مبلغ اصلی چک"
                aria-invalid={invalidPrincipal}
                aria-describedby={invalidPrincipal ? 'cp-invalid-number' : undefined}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="cp-manual"
                type="checkbox"
                checked={useManualIndex}
                onChange={(e) => setUseManualIndex(e.target.checked)}
                className="rounded"
                aria-label="ورود دستی شاخص CPI"
              />
              <label htmlFor="cp-manual" className="text-sm text-(--text-muted)">
                ورود دستی شاخص CPI
              </label>
            </div>

            {useManualIndex ? (
              <>
                <div>
                  <label htmlFor="cp-due-index" className="text-sm text-(--text-muted)">
                    شاخص CPI سال سررسید
                  </label>
                  <input
                    id="cp-due-index"
                    type="text"
                    inputMode="decimal"
                    value={dueIndexManual}
                    onChange={(e) => setDueIndexManual(e.target.value)}
                    placeholder="مثال: ۴۰۸.۸"
                    className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                    aria-label="شاخص CPI سال سررسید"
                    aria-invalid={invalidDueIndex}
                    aria-describedby={invalidDueIndex ? 'cp-invalid-number' : undefined}
                  />
                </div>
                <div>
                  <label htmlFor="cp-pay-index" className="text-sm text-(--text-muted)">
                    شاخص CPI سال پرداخت
                  </label>
                  <input
                    id="cp-pay-index"
                    type="text"
                    inputMode="decimal"
                    value={payIndexManual}
                    onChange={(e) => setPayIndexManual(e.target.value)}
                    placeholder="مثال: ۱۲۸۰"
                    className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                    aria-label="شاخص CPI سال پرداخت"
                    aria-invalid={invalidPayIndex}
                    aria-describedby={invalidPayIndex ? 'cp-invalid-number' : undefined}
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="cp-due-year" className="text-sm text-(--text-muted)">
                    سال سررسید چک
                  </label>
                  <select
                    id="cp-due-year"
                    value={dueYear}
                    onChange={(e) => setDueYear(e.target.value)}
                    className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                    aria-label="سال سررسید چک"
                  >
                    {Object.keys(CPI_INDEXES).map((y) => (
                      <option key={y} value={y}>
                        {y} (شاخص: {CPI_INDEXES[parseInt(y)]})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-pay-year" className="text-sm text-(--text-muted)">
                    سال پرداخت
                  </label>
                  <select
                    id="cp-pay-year"
                    value={payYear}
                    onChange={(e) => setPayYear(e.target.value)}
                    className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                    aria-label="سال پرداخت"
                  >
                    {Object.keys(CPI_INDEXES).map((y) => (
                      <option key={y} value={y}>
                        {y} (شاخص: {CPI_INDEXES[parseInt(y)]})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
            {invalidPrincipal || invalidDueIndex || invalidPayIndex ? (
              <p id="cp-invalid-number" role="status" className="text-sm text-(--text-muted)">
                مقدار مشخص‌شده باید یک عدد بزرگ‌تر از صفر باشد.
              </p>
            ) : null}
          </div>
          <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
            فرمول: (شاخص سال پرداخت ÷ شاخص سال سررسید) × مبلغ اصلی = مبلغ قابل پرداخت به نرخ روز
          </div>
        </Card>

        {result ? (
          <Card
            className="p-6 space-y-3"
            role="region"
            aria-live="polite"
            aria-label="نتیجه محاسبه خسارت"
          >
            <h2 className="text-lg font-semibold text-(--text-primary)">نتیجه محاسبه</h2>
            <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
              <span className="text-sm text-(--text-muted)">مبلغ اصلی چک</span>
              <span className="text-sm font-bold text-(--text-primary)">
                {formatMoneyFa(result.principal)} تومان
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
              <span className="text-sm text-(--text-muted)">خسارت تأخیر تأدیه</span>
              <span className="text-sm font-bold text-success">
                {formatMoneyFa(result.penalty)} تومان
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
              <span className="text-sm text-(--text-muted)">نسبت افزایش</span>
              <span className="text-sm font-bold text-(--text-primary)">
                {result.ratio.toFixed(4)}
              </span>
            </div>
            <div className="pt-2">
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm font-semibold text-(--text-primary)">
                  مبلغ قابل پرداخت به نرخ روز
                </span>
                <span className="text-lg font-bold text-success">
                  {formatMoneyFa(result.total)} تومان
                </span>
              </div>
            </div>
            <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
              ⚠️ این محاسبات صرفاً جهت اطلاع‌رسانی است و جایگزین حکم دادگاه نیست.
            </div>
            <ShareResult
              title="محاسبه خسارت تأخیر تأدیه چک"
              text={`خسارت: ${formatMoneyFa(result.penalty)} تومان | مبلغ قابل پرداخت: ${formatMoneyFa(result.total)} تومان`}
            />
          </Card>
        ) : null}
      </div>

      <FinancialTransparencyBox
        calculationName="شفافیت محاسبه خسارت تأخیر تأدیه چک"
        formulaSummary="(شاخص سال پرداخت ÷ شاخص سال سررسید) × مبلغ اصلی"
        legalBasis="ماده ۵۲۲ قانون آیین دادرسی مدنی"
        dataSource="شاخص CPI بانک مرکزی ج.ا.ایران"
        lastUpdated="۱۴۰۵"
      />
    </div>
  );
}
