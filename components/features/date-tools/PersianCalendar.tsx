'use client';

import DateToolReady from './DateToolReady';

import { useState, useMemo, useSyncExternalStore } from 'react';
import { Card } from '@/components/ui';
import {
  createUtcDate,
  gregorianToJalali,
  isLeapJalali,
  isValidJalaliDate,
  parseDatePartsInput,
  jalaliToGregorian,
} from '@/features/date-tools/date-tools.logic';

const PERSIAN_MONTHS = [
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
// Allow a line break before شنبه only when the full name won't fit its column.
const PERSIAN_WEEKDAYS = [
  ['شنبه'],
  ['یک', 'شنبه'],
  ['دو', 'شنبه'],
  ['سه‌', 'شنبه'],
  ['چهار', 'شنبه'],
  ['پنج', 'شنبه'],
  ['جمعه'],
] as const;
const DAYS_IN_MONTH = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29]; // 29 for Esfand in non-leap

function getDaysInPersianMonth(year: number, month: number): number {
  if (month === 12) {
    return isLeapJalali(year) ? 30 : 29;
  }
  return DAYS_IN_MONTH[month - 1] ?? 30;
}

function getFirstDayOfWeek(year: number, month: number): number {
  const weekday = createUtcDate(jalaliToGregorian(year, month, 1)).getUTCDay();
  // JavaScript starts the week on Sunday. The calendar starts on Saturday.
  return (weekday + 1) % 7;
}

function subscribeToLocalDate(onChange: () => void) {
  let timer: number;
  function scheduleMidnight() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = window.setTimeout(refresh, midnight.getTime() - now.getTime());
  }
  function refresh() {
    window.clearTimeout(timer);
    scheduleMidnight();
    onChange();
  }
  scheduleMidnight();
  document.addEventListener('visibilitychange', refresh);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
  };
}

function getLocalDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}

export default function PersianCalendarPage({ initialDate }: { initialDate: string }) {
  const date = useSyncExternalStore(subscribeToLocalDate, getLocalDate, () => initialDate);
  const today = useMemo(() => {
    const [year = 0, month = 0, day = 0] = date.split('-').map(Number);
    return gregorianToJalali(year, month, day);
  }, [date]);
  const [selected, setSelected] = useState<{ year: number; month: number } | null>(null);
  const { year: selectedYear, month: selectedMonth } = selected ?? today;
  const [jumpYear, setJumpYear] = useState<string | null>(null);
  const [jumpMonth, setJumpMonth] = useState<string | null>(null);
  const [jumpError, setJumpError] = useState(false);
  const clearJump = () => {
    setJumpYear(null);
    setJumpMonth(null);
    setJumpError(false);
  };
  const showMonth = (year: number, month: number) => {
    if (!isValidJalaliDate({ year, month, day: 1 })) {
      return;
    }
    setSelected({ year, month });
    clearJump();
  };
  const jump = () => {
    const date = parseDatePartsInput({
      year: jumpYear ?? String(selectedYear),
      month: jumpMonth ?? String(selectedMonth),
      day: '1',
    });
    if (!date || !isValidJalaliDate(date)) {
      setJumpError(true);
      return;
    }
    showMonth(date.year, date.month);
  };

  const calendar = useMemo(() => {
    const daysInMonth = getDaysInPersianMonth(selectedYear, selectedMonth);
    const firstDay = getFirstDayOfWeek(selectedYear, selectedMonth);
    const days: Array<{ day: number; isToday: boolean; isEmpty: boolean }> = [];
    for (let i = 0; i < firstDay; i++) {
      days.push({ day: 0, isToday: false, isEmpty: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({
        day: d,
        isToday: d === today.day && selectedMonth === today.month && selectedYear === today.year,
        isEmpty: false,
      });
    }
    return days;
  }, [selectedYear, selectedMonth, today]);

  return (
    <DateToolReady className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-success-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            تقویم فارسی {selectedYear}
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            امروز: {today.day} {PERSIAN_MONTHS[today.month - 1]} {today.year}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() =>
            selectedMonth === 1
              ? showMonth(selectedYear - 1, 12)
              : showMonth(selectedYear, selectedMonth - 1)
          }
          disabled={selectedYear === 1 && selectedMonth === 1}
          className="min-h-11 min-w-11 px-3 py-1 rounded-full bg-(--surface-1) border border-(--border-light) text-sm hover:bg-(--bg-subtle) disabled:opacity-50"
          aria-label="ماه قبل"
        >
          ◀
        </button>
        <span className="text-lg font-bold text-(--text-primary)">
          {PERSIAN_MONTHS[selectedMonth - 1]} {selectedYear}
        </span>
        <button
          type="button"
          onClick={() =>
            selectedMonth === 12
              ? showMonth(selectedYear + 1, 1)
              : showMonth(selectedYear, selectedMonth + 1)
          }
          disabled={selectedYear === 3177 && selectedMonth === 12}
          className="min-h-11 min-w-11 px-3 py-1 rounded-full bg-(--surface-1) border border-(--border-light) text-sm hover:bg-(--bg-subtle) disabled:opacity-50"
          aria-label="ماه بعد"
        >
          ▶
        </button>
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            clearJump();
          }}
          className="min-h-11 min-w-11 px-3 py-1 rounded-full bg-primary text-(--text-inverted) text-sm font-semibold"
        >
          امروز
        </button>
      </div>

      <Card className="p-4 space-y-3">
        <form
          className="grid grid-cols-2 gap-3 items-end sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            jump();
          }}
        >
          <label className="min-w-0 space-y-1 text-sm text-(--text-muted)">
            سال تقویم
            <input
              type="text"
              inputMode="numeric"
              value={jumpYear ?? String(selectedYear)}
              onChange={(event) => {
                setJumpYear(event.target.value);
                setJumpError(false);
              }}
              className="w-full min-h-11 rounded-md border border-(--border-light) bg-(--surface-1) px-2"
            />
          </label>
          <label className="min-w-0 space-y-1 text-sm text-(--text-muted)">
            ماه تقویم
            <select
              value={jumpMonth ?? String(selectedMonth)}
              onChange={(event) => setJumpMonth(event.target.value)}
              className="w-full min-h-11 rounded-md border border-(--border-light) bg-(--surface-1) px-2"
            >
              {PERSIAN_MONTHS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="col-span-2 sm:col-span-1 min-h-11 rounded-md bg-primary px-3 font-semibold text-(--text-inverted)"
          >
            نمایش ماه
          </button>
        </form>
        {jumpError ? (
          <p role="alert" className="text-sm text-danger">
            سال شمسی باید عدد صحیح بین ۱ و ۳۱۷۷ باشد.
          </p>
        ) : null}
      </Card>
      <Card className="p-4">
        <div className="grid grid-cols-7 gap-1">
          {PERSIAN_WEEKDAYS.map(([start, end]) => (
            <div
              key={start}
              className="content-center py-2 text-center text-xs font-bold text-(--text-muted)"
            >
              {start}
              {end ? <wbr /> : null}
              {end}
            </div>
          ))}
          {calendar.map((cell, i) => (
            <div
              key={i}
              className={`text-center py-2 rounded-md text-sm ${(() => {
                if (cell.isEmpty) {
                  return '';
                }
                if (cell.isToday) {
                  return 'bg-primary text-(--text-inverted) font-bold';
                }
                return 'hover:bg-(--bg-subtle)';
              })()}`}
            >
              {cell.isEmpty ? '' : cell.day.toLocaleString('fa')}
            </div>
          ))}
        </div>
      </Card>
    </DateToolReady>
  );
}
