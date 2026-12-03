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
  const [dueIndexInput, setDueIndexInput] = useState('');
  const [payIndexInput, setPayIndexInput] = useState('');

  const dueIndex = parsePositiveDecimal(dueIndexInput);
  const payIndex = parsePositiveDecimal(payIndexInput);
  const principalNum = parsePositiveDecimal(principal);
  const invalidPrincipal = Boolean(principal.trim()) && principalNum === null;
  const invalidDueIndex = Boolean(dueIndexInput.trim()) && dueIndex === null;
  const invalidPayIndex = Boolean(payIndexInput.trim()) && payIndex === null;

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
            برآورد خسارت با مبلغ اصلی چک و شاخص‌های ماه سررسید و ماه پرداخت.
          </p>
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

            <p className="text-sm text-(--text-muted)">
              عدد هر ماه را از همان جدول شاخص بانک مرکزی و با سال پایهٔ یکسان وارد کنید.
            </p>
            <div>
              <label htmlFor="cp-due-index" className="text-sm text-(--text-muted)">
                شاخص ماه سررسید چک
              </label>
              <input
                id="cp-due-index"
                type="text"
                inputMode="decimal"
                value={dueIndexInput}
                onChange={(e) => setDueIndexInput(e.target.value)}
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="شاخص ماه سررسید چک"
                aria-invalid={invalidDueIndex}
                aria-describedby={invalidDueIndex ? 'cp-invalid-number' : undefined}
              />
            </div>
            <div>
              <label htmlFor="cp-pay-index" className="text-sm text-(--text-muted)">
                شاخص ماه پرداخت چک
              </label>
              <input
                id="cp-pay-index"
                type="text"
                inputMode="decimal"
                value={payIndexInput}
                onChange={(e) => setPayIndexInput(e.target.value)}
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="شاخص ماه پرداخت چک"
                aria-invalid={invalidPayIndex}
                aria-describedby={invalidPayIndex ? 'cp-invalid-number' : undefined}
              />
            </div>
            {invalidPrincipal || invalidDueIndex || invalidPayIndex ? (
              <p id="cp-invalid-number" role="status" className="text-sm text-(--text-muted)">
                مقدار مشخص‌شده باید یک عدد بزرگ‌تر از صفر باشد.
              </p>
            ) : null}
          </div>
          <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
            فرمول: (شاخص ماه پرداخت ÷ شاخص ماه سررسید) × مبلغ اصلی = مبلغ کل برآوردی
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
                <span className="text-sm font-semibold text-(--text-primary)">مبلغ کل برآوردی</span>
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
              text={`خسارت: ${formatMoneyFa(result.penalty)} تومان | مبلغ کل برآوردی: ${formatMoneyFa(result.total)} تومان`}
            />
          </Card>
        ) : null}
      </div>

      <FinancialTransparencyBox
        calculationName="شفافیت محاسبه خسارت تأخیر تأدیه چک"
        formulaSummary="(شاخص ماه پرداخت ÷ شاخص ماه سررسید) × مبلغ اصلی"
        dataSource="اعداد شاخص واردشده توسط کاربر"
      />
    </div>
  );
}
