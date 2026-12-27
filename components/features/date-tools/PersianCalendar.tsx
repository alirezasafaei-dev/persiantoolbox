'use client';

import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Card } from '@/components/ui';
import {
  createUtcDate,
  getUtcDateParts,
  getWeekdayName,
  type DateParts,
  gregorianToJalali,
  isLeapJalali,
  isValidJalaliDate,
  parseDatePartsInput,
  jalaliToGregorian,
} from '@/features/date-tools/date-tools.logic';
import DateToolReady from './DateToolReady';
import { useTehranToday } from './useTehranToday';

const gregorianDate = new Intl.DateTimeFormat('fa-IR-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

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
  window.addEventListener('pageshow', refresh);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener('pageshow', refresh);
  };
}

function getLocalDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((value) => String(value).padStart(2, '0'))
    .join('-');
}

function persianDate(date: DateParts) {
  return `${date.day.toLocaleString('fa-IR')} ${PERSIAN_MONTHS[date.month - 1]} ${date.year.toLocaleString('fa-IR', { useGrouping: false })}`;
}

function asJalali(iso: string) {
  const { year, month, day } = getUtcDateParts(new Date(`${iso}T00:00:00Z`));
  return gregorianToJalali(year, month, day);
}

export default function PersianCalendarPage({ initialDate }: { initialDate: string }) {
  const tehran = useTehranToday() ?? initialDate;
  const local = useSyncExternalStore(subscribeToLocalDate, getLocalDate, () => initialDate);
  const [followTehran, setFollowTehran] = useState(false);
  const tehranInstant = new Date(`${tehran}T00:00:00Z`);
  const tehranDate = useMemo(() => asJalali(tehran), [tehran]);
  const deviceDate = useMemo(() => asJalali(local), [local]);
  const today = followTehran ? tehranDate : deviceDate;
  const [selected, setSelected] = useState<{ year: number; month: number } | null>(null);
  const { year: selectedYear, month: selectedMonth } = selected ?? today;
  const [jumpYear, setJumpYear] = useState<string | null>(null);
  const [jumpMonth, setJumpMonth] = useState<string | null>(null);
  const [jumpError, setJumpError] = useState(false);
  const yearInput = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const clearJump = () => {
    setJumpYear(null);
    setJumpMonth(null);
    setJumpError(false);
  };
  const showToday = () => {
    setSelected(null);
    clearJump();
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
      yearInput.current?.focus();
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
      <section className="space-y-3">
        <h1 className="text-2xl font-bold text-(--text-primary) md:text-3xl">
          تقویم فارسی {selectedYear.toLocaleString('fa-IR', { useGrouping: false })}
        </h1>
        <p className="text-base leading-8 text-(--text-primary)" aria-live="polite">
          امروز به وقت تهران،{' '}
          <time dateTime={tehran} className="font-semibold">
            {getWeekdayName(getUtcDateParts(tehranInstant))} {persianDate(tehranDate)}، برابر با{' '}
            {gregorianDate.format(tehranInstant)}
          </time>{' '}
          است.
        </p>
        {local !== tehran ? (
          <div className="flex flex-wrap items-center gap-x-4 rounded-xl border border-(--border-light) bg-(--surface-1) px-3 py-2 text-sm leading-7">
            <p className="text-(--text-secondary)">
              تاریخ دستگاه شما {persianDate(deviceDate)} است. مبنای تقویم{' '}
              {followTehran ? 'تهران' : 'دستگاه شما'} است.
            </p>
            <button
              type="button"
              className="min-h-11 font-semibold text-primary"
              onClick={() => {
                setFollowTehran(!followTehran);
                showToday();
              }}
            >
              {followTehran ? 'نمایش امروز دستگاه' : 'نمایش امروز تهران'}
            </button>
          </div>
        ) : null}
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
          onClick={showToday}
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
              ref={yearInput}
              inputMode="numeric"
              aria-invalid={jumpError || undefined}
              aria-describedby={jumpError ? errorId : undefined}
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
          <p id={errorId} role="alert" className="text-sm text-danger">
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
              aria-current={cell.isToday ? 'date' : undefined}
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
