'use client';

import DateToolReady from './DateToolReady';

import { useState, useMemo } from 'react';
import { Card } from '@/components/ui';
import {
  jalaliToGregorian,
  gregorianToJalali,
  isValidJalaliDate,
  isValidGregorianDate,
} from '@/features/date-tools/date-tools.logic';
import { toEnglishDigits } from '@/shared/utils/numbers';

function gregorianToJd(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function jdToGregorian(jd: number): { year: number; month: number; day: number } {
  const a = jd + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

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

function parseInteger(raw: string, allowSign = false): number | null {
  const normalized = toEnglishDigits(raw).trim().replace(/^−/, '-');
  const pattern = allowSign ? /^[+-]?\d+$/ : /^\d+$/;
  if (!pattern.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  return Number.isSafeInteger(value) ? value : null;
}

const firstGregorianDay = gregorianToJd(1, 1, 1);
const lastGregorianDay = gregorianToJd(9999, 12, 31);

export default function WeekdayFinderPage() {
  const [mode, setMode] = useState<'jalali' | 'gregorian'>('jalali');
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  const [offset, setOffset] = useState('0');

  const result = useMemo(() => {
    const y = parseInteger(year);
    const m = parseInteger(month);
    const d = parseInteger(day);
    const off = offset.trim() ? parseInteger(offset, true) : 0;
    if (y === null || m === null || d === null || off === null) {
      return null;
    }
    if (mode === 'jalali' && !isValidJalaliDate({ year: y, month: m, day: d })) {
      return null;
    }
    if (mode === 'gregorian' && !isValidGregorianDate({ year: y, month: m, day: d })) {
      return null;
    }
    try {
      let g: { year: number; month: number; day: number };
      if (mode === 'jalali') {
        g = jalaliToGregorian(y, m, d);
      } else {
        g = { year: y, month: m, day: d };
      }
      const jd = gregorianToJd(g.year, g.month, g.day) + off;
      if (jd < firstGregorianDay || jd > lastGregorianDay) {
        return null;
      }
      const shifted = jdToGregorian(jd);
      const shiftedJd = gregorianToJd(shifted.year, shifted.month, shifted.day);
      const weekdayIndex = (shiftedJd + 1) % 7;
      const persian = gregorianToJalali(shifted.year, shifted.month, shifted.day);
      return {
        weekday: WEEKDAYS[weekdayIndex] ?? '',
        gregorian: shifted,
        persian,
        gregorianStr: `${shifted.year} ${gregorianMonths[shifted.month - 1]} ${shifted.day}`,
        persianStr: `${persian.year}/${String(persian.month).padStart(2, '0')}/${String(persian.day).padStart(2, '0')}`,
      };
    } catch {
      return null;
    }
  }, [mode, year, month, day, offset]);

  const showError = Boolean(year.trim() && month.trim() && day.trim()) && result === null;

  return (
    <DateToolReady className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">روز هفته</h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            روز هفته هر تاریخ شمسی یا میلادی را با جابجایی روز محاسبه کنید.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          { value: 'jalali', label: 'تاریخ شمسی' },
          { value: 'gregorian', label: 'تاریخ میلادی' },
        ].map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setMode(opt.value as typeof mode)}
            aria-pressed={mode === opt.value}
            className={`min-h-11 px-4 py-2 rounded-full text-sm font-semibold transition-all ${
              mode === opt.value
                ? 'bg-primary text-(--text-inverted)'
                : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-semibold text-(--text-primary)">
          {mode === 'jalali' ? 'تاریخ شمسی' : 'تاریخ میلادی'}
        </h2>
        <div className="grid gap-4 grid-cols-3">
          <div>
            <label htmlFor="wk-year" className="text-sm text-(--text-muted)">
              سال
            </label>
            <input
              id="wk-year"
              type="text"
              inputMode="numeric"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder={mode === 'jalali' ? '۱۴۰۵' : '2026'}
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="سال"
            />
          </div>
          <div>
            <label htmlFor="wk-month" className="text-sm text-(--text-muted)">
              ماه
            </label>
            <input
              id="wk-month"
              type="text"
              inputMode="numeric"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              placeholder="۴"
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="ماه"
            />
          </div>
          <div>
            <label htmlFor="wk-day" className="text-sm text-(--text-muted)">
              روز
            </label>
            <input
              id="wk-day"
              type="text"
              inputMode="numeric"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              placeholder="۱"
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="روز"
            />
          </div>
        </div>
        <div>
          <label htmlFor="wk-offset" className="text-sm text-(--text-muted)">
            جابجایی (روز)
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="wk-offset"
              type="text"
              inputMode="numeric"
              value={offset}
              onChange={(e) => setOffset(e.target.value)}
              placeholder="0"
              className="min-w-0 flex-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="جابجایی روز"
            />
            <button
              type="button"
              aria-label="تغییر علامت جابه‌جایی"
              onClick={() => {
                const value = offset.trim() ? parseInteger(offset, true) : 0;
                if (value !== null) {
                  setOffset(String(-value));
                }
              }}
              className="min-h-11 min-w-11 rounded-md border border-(--border-light) bg-(--surface-1) px-3 font-semibold"
            >
              ±
            </button>
          </div>
          <p className="mt-1 text-sm text-(--text-muted)">
            برای رفتن به روزهای قبل علامت منفی را انتخاب کنید. بازهٔ تاریخ شمسی ۱ تا ۳۱۷۷ است.
          </p>
        </div>
        {showError ? (
          <p role="alert" className="text-sm text-danger">
            تاریخ و جابجایی را با عدد صحیح وارد کنید. تاریخ حاصل باید در بازهٔ معتبر باشد.
          </p>
        ) : null}
      </Card>

      {result ? (
        <Card className="p-6 border-success/30 bg-[rgb(var(--color-success-rgb)/0.05)]">
          <h3 className="text-lg font-semibold text-(--text-primary) mb-3">نتیجه</h3>
          <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
            <div>
              <div className="text-xs text-(--text-muted)">روز هفته</div>
              <div className="text-2xl font-bold text-success">{result.weekday}</div>
            </div>
            <div>
              <div className="text-xs text-(--text-muted)">تاریخ میلادی</div>
              <div className="text-lg font-bold text-(--text-primary)">{result.gregorianStr}</div>
            </div>
            <div>
              <div className="text-xs text-(--text-muted)">تاریخ شمسی</div>
              <div className="text-lg font-bold text-(--text-primary)">{result.persianStr}</div>
            </div>
          </div>
        </Card>
      ) : null}
    </DateToolReady>
  );
}
