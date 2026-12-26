'use client';

import DateToolReady from './DateToolReady';

import { useState, useMemo } from 'react';
import { Card } from '@/components/ui';
import {
  jalaliToGregorian,
  gregorianToJalali,
  differenceInDays,
  differenceInYmd,
  compareDateParts,
  isValidJalaliDate,
  isValidGregorianDate,
  parseDatePartsInput,
} from '@/features/date-tools/date-tools.logic';

export default function AgeCalculatorPage() {
  const [mode, setMode] = useState<'jalali' | 'gregorian'>('jalali');
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthDay, setBirthDay] = useState('');

  const today = useMemo(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }, []);

  const { result, error } = useMemo(() => {
    if (![birthYear, birthMonth, birthDay].every((part) => part.trim() !== '')) {
      return { result: null, error: null };
    }
    const birth = parseDatePartsInput({ year: birthYear, month: birthMonth, day: birthDay });
    if (!birth || !(mode === 'jalali' ? isValidJalaliDate(birth) : isValidGregorianDate(birth))) {
      return { result: null, error: 'تاریخ تولد معتبر نیست. سال، ماه و روز صحیح را وارد کنید.' };
    }
    try {
      const birthG =
        mode === 'jalali' ? jalaliToGregorian(birth.year, birth.month, birth.day) : birth;
      if (compareDateParts(birthG, today) > 0) {
        return { result: null, error: 'تاریخ تولد نمی‌تواند در آینده باشد.' };
      }
      return {
        result: {
          ...differenceInYmd(birthG, today),
          totalDays: differenceInDays(birthG, today),
          persian: gregorianToJalali(birthG.year, birthG.month, birthG.day),
        },
        error: null,
      };
    } catch {
      return {
        result: null,
        error: 'تاریخ تولد خارج از بازهٔ پشتیبانی‌شده (سال شمسی ۱ تا ۳۱۷۷) است.',
      };
    }
  }, [mode, birthYear, birthMonth, birthDay, today]);

  return (
    <DateToolReady className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">محاسبه سن</h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            سن دقیق خود را بر اساس تاریخ تولد شمسی یا میلادی محاسبه کنید.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          { value: 'jalali', label: 'تولد شمسی' },
          { value: 'gregorian', label: 'تولد میلادی' },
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
        <h2 className="text-lg font-semibold text-(--text-primary)">تاریخ تولد</h2>
        <div className="grid gap-4 grid-cols-3">
          <div>
            <label htmlFor="age-year" className="text-sm text-(--text-muted)">
              سال
            </label>
            <input
              id="age-year"
              type="text"
              inputMode="numeric"
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              placeholder={mode === 'jalali' ? '۱۳۷۵' : '1996'}
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="سال تولد"
            />
          </div>
          <div>
            <label htmlFor="age-month" className="text-sm text-(--text-muted)">
              ماه
            </label>
            <input
              id="age-month"
              type="text"
              inputMode="numeric"
              value={birthMonth}
              onChange={(e) => setBirthMonth(e.target.value)}
              placeholder="۶"
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="ماه تولد"
            />
          </div>
          <div>
            <label htmlFor="age-day" className="text-sm text-(--text-muted)">
              روز
            </label>
            <input
              id="age-day"
              type="text"
              inputMode="numeric"
              value={birthDay}
              onChange={(e) => setBirthDay(e.target.value)}
              placeholder="۱۵"
              className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              aria-label="روز تولد"
            />
          </div>
        </div>
        <p className="text-sm text-(--text-muted)">
          بازهٔ پشتیبانی‌شده: سال شمسی ۱ تا ۳۱۷۷ و معادل میلادی آن. تاریخ تولد نباید از امروز جلوتر
          باشد.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      {result ? (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">🎂</div>
            <div className="text-2xl font-bold text-primary">
              {result.years.toLocaleString('fa')}
            </div>
            <div className="text-xs text-(--text-muted) mt-1">سال</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">📅</div>
            <div className="text-2xl font-bold text-primary">
              {result.months.toLocaleString('fa')}
            </div>
            <div className="text-xs text-(--text-muted) mt-1">ماه</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">📆</div>
            <div className="text-2xl font-bold text-primary">
              {result.days.toLocaleString('fa')}
            </div>
            <div className="text-xs text-(--text-muted) mt-1">روز</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">⏳</div>
            <div className="text-2xl font-bold text-primary">
              {result.totalDays.toLocaleString('fa')}
            </div>
            <div className="text-xs text-(--text-muted) mt-1">روز کل</div>
          </Card>
        </div>
      ) : null}

      {result ? (
        <Card className="p-6 border-success/30 bg-[rgb(var(--color-success-rgb)/0.05)]">
          <h3 className="text-lg font-semibold text-(--text-primary) mb-2">سن دقیق شما</h3>
          <div className="text-2xl font-bold text-success">
            {result.years} سال و {result.months} ماه و {result.days} روز
          </div>
          <div className="text-sm text-(--text-muted) mt-2">
            سال، ماه و روز بر پایهٔ تقویم میلادی محاسبه شده‌اند.
          </div>
          <div className="text-sm text-(--text-muted) mt-2">
            تاریخ تولد شمسی: {result.persian.year}/{String(result.persian.month).padStart(2, '0')}/
            {String(result.persian.day).padStart(2, '0')}
          </div>
        </Card>
      ) : null}
    </DateToolReady>
  );
}
