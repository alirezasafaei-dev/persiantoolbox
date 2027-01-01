'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';

import { toEnglishDigits } from '@/shared/utils/numbers';

const banks = [
  'بانک ملی',
  'بانک ملت',
  'بانک صادرات',
  'بانک تجارت',
  'بانک رفاه',
  'بانک سپه',
  'پست‌بانک',
  'بانک کشاورزی',
];
function parse(value: string, rate = false) {
  const normalized = toEnglishDigits(value.trim()).replaceAll('٬', ',').replaceAll('٫', '.');
  if (rate) {
    return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
  }
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized)
    ? Number(normalized.replaceAll(',', ''))
    : NaN;
}
export default function BankRateComparatorPage() {
  const [depositAmount, setDepositAmount] = useState('100000000');
  const [duration, setDuration] = useState<'short' | 'mid' | 'long'>('long');
  const [rates, setRates] = useState<Record<string, string>>({});
  const amount = parse(depositAmount);
  const amountOK = Number.isSafeInteger(amount) && amount > 0;
  const offers = banks.map((name) => {
    const key = duration + name;
    const value = rates[key] ?? '';
    const rate = parse(value, true);
    const yearly = (amount * rate) / 100;
    const valid = Number.isFinite(rate) && Number.isSafeInteger(Math.round(yearly));
    return { key, name, rate, value, yearly, valid };
  });
  const entered = offers.filter((o) => o.value.trim());
  const invalid = entered.some((o) => !o.valid);
  const sorted = amountOK && !invalid ? [...entered].sort((a, b) => b.rate - a.rate) : [];
  const highest = sorted[0]?.rate;
  const tied = sorted.length > 1 && highest === sorted[1]?.rate;
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-warning-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            مقایسه نرخ سود بانک‌ها
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            نرخ سالانهٔ پیشنهاد هر بانک را برای دورهٔ انتخابی وارد کنید. نرخ رسمی یا لحظه‌ای نمایش
            داده نمی‌شود. تاریخ، مدت و شرایط برداشت را از بانک بپرسید.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-4">
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="bank-amount" className="text-sm text-(--text-muted)">
            مبلغ سپرده (تومان)
          </label>
          <input
            id="bank-amount"
            inputMode="numeric"
            aria-invalid={!amountOK}
            type="text"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
            aria-label="مبلغ سپرده"
          />
        </div>
        <div className="flex gap-2 items-end">
          {[
            { value: 'short' as const, label: 'کوتاه‌مدت' },
            { value: 'mid' as const, label: 'میان‌مدت' },
            { value: 'long' as const, label: 'بلندمدت' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDuration(opt.value)}
              aria-pressed={duration === opt.value}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${duration === opt.value ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="mb-3 font-bold">نرخ‌های سالانهٔ پیشنهادی (درصد)</legend>
        {offers.map(({ key, name, value, valid }) => (
          <label key={key} className="space-y-2">
            {name}
            <input
              className="input-field min-h-11 w-full"
              dir="ltr"
              inputMode="decimal"
              aria-label={`نرخ سالانه ${name}`}
              value={value}
              aria-invalid={amountOK && value.trim().length > 0 ? !valid : false}
              placeholder="٪"
              onChange={(e) => {
                const v = e.target.value;
                setRates((prev) => ({ ...prev, [key]: v }));
              }}
            />
          </label>
        ))}
      </fieldset>
      <p>
        سود سادهٔ سالانه برابر مبلغ سپرده ضرب در نرخ سالانه تقسیم بر ۱۰۰ است. میانگین ماهانه
        یک‌دوازدهم آن است. مبلغ واقعی به مدت، شیوهٔ پرداخت و شرایط بانک بستگی دارد.
      </p>
      {!amountOK || invalid ? (
        <p role="alert" className="text-danger">
          مبلغ را به تومان کامل و مثبت و نرخ‌ها را به درصد نامنفی و در محدودهٔ قابل محاسبه وارد
          کنید.
        </p>
      ) : null}
      {amountOK && !entered.length ? (
        <p>برای شروع، نرخ یک بانک را وارد کنید. خانه‌های خالی مقایسه نمی‌شوند.</p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {sorted.map(({ key, name, rate, yearly }) => (
          <Card key={key} className="p-4 space-y-2">
            <h3 className="font-bold">{name}</h3>
            {sorted.length > 1 && rate === highest ? (
              <span className="text-sm">
                {tied ? 'بالاترین نرخ مشترک' : 'بالاترین نرخ واردشده'}
              </span>
            ) : null}
            <div className="text-2xl font-bold text-primary">
              {rate.toLocaleString('fa-IR', { maximumSignificantDigits: 17 })}٪
            </div>
            <div>میانگین سود ماهانه: {formatMoneyFa(yearly / 12)} تومان</div>
            <div>سود سالانه: {formatMoneyFa(yearly)} تومان</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
