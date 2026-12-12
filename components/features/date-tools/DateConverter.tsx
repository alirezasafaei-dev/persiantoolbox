'use client';

import { useState, useMemo } from 'react';
import { Card } from '@/components/ui';
import {
  jalaliToGregorian,
  gregorianToJalali,
  isValidJalaliDate,
  isValidGregorianDate,
  parseDatePartsInput,
} from '@/features/date-tools/date-tools.logic';
import { useToast } from '@/shared/ui/toast-context';

const persianMonths = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];
const gregorianMonths = [
  'ژانویه',
  'فوریه',
  'مارس',
  'آوریل',
  'مه',
  'ژوئن',
  'ژوئیه',
  'اوت',
  'سپتامبر',
  'اکتبر',
  'نوامبر',
  'دسامبر',
];

export default function DateConverterPage() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'shamsi-to-gregorian' | 'gregorian-to-shamsi'>(
    'shamsi-to-gregorian',
  );

  const [shamsiYear, setShamsiYear] = useState('');
  const [shamsiMonth, setShamsiMonth] = useState('');
  const [shamsiDay, setShamsiDay] = useState('');

  const [gregorianYear, setGregorianYear] = useState('');
  const [gregorianMonth, setGregorianMonth] = useState('');
  const [gregorianDay, setGregorianDay] = useState('');

  const result = useMemo(() => {
    if (mode === 'shamsi-to-gregorian') {
      const date = parseDatePartsInput({ year: shamsiYear, month: shamsiMonth, day: shamsiDay });
      if (!date || !isValidJalaliDate(date)) {
        return null;
      }
      try {
        const g = jalaliToGregorian(date.year, date.month, date.day);
        return {
          title: 'تاریخ میلادی',
          date: `${gregorianMonths[g.month - 1]} ${g.day}, ${g.year}`,
          iso: `${g.year}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`,
        };
      } catch {
        return null;
      }
    } else {
      const date = parseDatePartsInput({
        year: gregorianYear,
        month: gregorianMonth,
        day: gregorianDay,
      });
      if (!date || !isValidGregorianDate(date)) {
        return null;
      }
      try {
        const p = gregorianToJalali(date.year, date.month, date.day);
        return {
          title: 'تاریخ شمسی',
          date: `${p.day} ${persianMonths[p.month - 1]} ${p.year}`,
          iso: `${p.year}/${String(p.month).padStart(2, '0')}/${String(p.day).padStart(2, '0')}`,
        };
      } catch {
        return null;
      }
    }
  }, [mode, shamsiYear, shamsiMonth, shamsiDay, gregorianYear, gregorianMonth, gregorianDay]);

  const activeInputs =
    mode === 'shamsi-to-gregorian'
      ? [shamsiYear, shamsiMonth, shamsiDay]
      : [gregorianYear, gregorianMonth, gregorianDay];
  const invalidDate = !result && activeInputs.every((part) => part.trim());

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-success-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            تبدیل تاریخ شمسی و میلادی
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            تاریخ شمسی (هجری خورشیدی) و میلادی (گریگورین) را به‌صورت آنی به یکدیگر تبدیل کنید.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          { value: 'shamsi-to-gregorian', label: 'شمسی → میلادی' },
          { value: 'gregorian-to-shamsi', label: 'میلادی → شمسی' },
        ].map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setMode(opt.value as typeof mode)}
            aria-pressed={mode === opt.value}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
              mode === opt.value
                ? 'bg-primary text-(--text-inverted)'
                : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {mode === 'shamsi-to-gregorian' ? (
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">تاریخ شمسی</h2>
          <div className="grid gap-4 grid-cols-3">
            <div>
              <label htmlFor="shamsi-year" className="text-sm text-(--text-muted)">
                سال
              </label>
              <input
                id="shamsi-year"
                type="text"
                inputMode="numeric"
                value={shamsiYear}
                onChange={(e) => setShamsiYear(e.target.value)}
                placeholder="۱۴۰۵"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="سال شمسی"
              />
            </div>
            <div>
              <label htmlFor="shamsi-month" className="text-sm text-(--text-muted)">
                ماه
              </label>
              <input
                id="shamsi-month"
                type="text"
                inputMode="numeric"
                value={shamsiMonth}
                onChange={(e) => setShamsiMonth(e.target.value)}
                placeholder="۳"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="ماه شمسی"
              />
            </div>
            <div>
              <label htmlFor="shamsi-day" className="text-sm text-(--text-muted)">
                روز
              </label>
              <input
                id="shamsi-day"
                type="text"
                inputMode="numeric"
                value={shamsiDay}
                onChange={(e) => setShamsiDay(e.target.value)}
                placeholder="۲۶"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="روز شمسی"
              />
            </div>
          </div>
        </Card>
      ) : (
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">تاریخ میلادی</h2>
          <div className="grid gap-4 grid-cols-3">
            <div>
              <label htmlFor="greg-year" className="text-sm text-(--text-muted)">
                سال
              </label>
              <input
                id="greg-year"
                type="text"
                inputMode="numeric"
                value={gregorianYear}
                onChange={(e) => setGregorianYear(e.target.value)}
                placeholder="2026"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="سال میلادی"
              />
            </div>
            <div>
              <label htmlFor="greg-month" className="text-sm text-(--text-muted)">
                ماه
              </label>
              <input
                id="greg-month"
                type="text"
                inputMode="numeric"
                value={gregorianMonth}
                onChange={(e) => setGregorianMonth(e.target.value)}
                placeholder="6"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="ماه میلادی"
              />
            </div>
            <div>
              <label htmlFor="greg-day" className="text-sm text-(--text-muted)">
                روز
              </label>
              <input
                id="greg-day"
                type="text"
                inputMode="numeric"
                value={gregorianDay}
                onChange={(e) => setGregorianDay(e.target.value)}
                placeholder="16"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="روز میلادی"
              />
            </div>
          </div>
        </Card>
      )}

      {invalidDate ? (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-[rgb(var(--color-danger-rgb)/0.08)] px-4 py-3 text-sm text-danger"
        >
          تاریخ واردشده معتبر نیست. سال، ماه و روز را با عدد صحیح وارد کنید و تعداد روزهای ماه را
          بررسی کنید.
        </p>
      ) : null}

      {result ? (
        <Card className="p-6 space-y-3 border-success/30 bg-[rgb(var(--color-success-rgb)/0.05)]">
          <h3 className="text-lg font-semibold text-(--text-primary)">{result.title}</h3>
          <div className="text-2xl font-bold text-success">{result.date}</div>
          <div className="text-sm text-(--text-muted) font-mono">{result.iso}</div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(result.iso);
              showToast('کپی شد');
            }}
            className="inline-flex items-center gap-2 rounded-[14px] bg-primary px-4 py-2 text-sm font-bold text-(--text-inverted) transition-all hover:brightness-110"
          >
            کپی
          </button>
        </Card>
      ) : null}
    </div>
  );
}
