'use client';

import DateToolReady from './DateToolReady';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui';
import { useToolFunnel } from '@/shared/analytics/useToolFunnel';
import {
  differenceInDays,
  getLocalDateParts,
  gregorianToJalali,
  isValidGregorianDate,
  isValidJalaliDate,
  jalaliToGregorian,
  parseDatePartsInput,
  type CalendarType,
  type DateParts,
  type DatePartsInput,
} from '@/features/date-tools/date-tools.logic';

type SupportedCalendar = Extract<CalendarType, 'jalali' | 'gregorian'>;

type DateInputState = DatePartsInput;

type DateInputsProps = {
  target: 'start' | 'end';
  label: string;
  value: DateInputState;
  calendar: SupportedCalendar;
  onChange: (field: keyof DateInputState, value: string) => void;
  onSetDate: (date: DateInputState) => void;
};

const EMPTY_DATE: DateInputState = { year: '', month: '', day: '' };
const FUNNEL_METADATA = { tool_id: 'date-difference' };

function readDateInputs(root: HTMLDivElement, target: DateInputsProps['target']): DateInputState {
  const read = (field: keyof DateInputState) =>
    root.querySelector<HTMLInputElement>(`#${target}-${field}`)?.value ?? '';
  return { year: read('year'), month: read('month'), day: read('day') };
}

const isComplete = (value: DateInputState) => Boolean(value.year && value.month && value.day);

const toGregorianDate = (value: DateParts, calendar: SupportedCalendar): DateParts | null => {
  if (calendar === 'jalali') {
    if (!isValidJalaliDate(value)) {
      return null;
    }
    return jalaliToGregorian(value.year, value.month, value.day);
  }

  return isValidGregorianDate(value) ? value : null;
};

function DateInputs({ target, label, value, calendar, onChange, onSetDate }: DateInputsProps) {
  const yearPlaceholder = calendar === 'jalali' ? '۱۴۰۵' : '2026';

  function setToday() {
    const now = getLocalDateParts(new Date());
    const today = calendar === 'jalali' ? gregorianToJalali(now.year, now.month, now.day) : now;
    const format = (part: number) => part.toLocaleString('fa-IR', { useGrouping: false });
    onSetDate({ year: format(today.year), month: format(today.month), day: format(today.day) });
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base! font-semibold text-(--text-primary)">{label}</h2>
        <button
          type="button"
          onClick={setToday}
          aria-label={`امروز برای ${label}`}
          className="min-h-11 rounded-lg border border-(--border-light) bg-(--surface-2) px-4 text-sm font-semibold text-primary hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
        >
          امروز
        </button>
      </div>
      <div
        className="grid grid-cols-3 gap-2 sm:gap-3"
        dir="ltr"
        onPaste={(event) => {
          const text = event.clipboardData.getData('text/plain').trim();
          const parts = /^([0-9۰-۹٠-٩]{4})([/-])([0-9۰-۹٠-٩]{1,2})\2([0-9۰-۹٠-٩]{1,2})$/.exec(text);
          if (!parts?.[1] || !parts[3] || !parts[4]) {
            return;
          }
          event.preventDefault();
          onSetDate({ year: parts[1], month: parts[3], day: parts[4] });
        }}
      >
        <div>
          <label htmlFor={`${target}-year`} className="text-xs text-(--text-muted)">
            سال
          </label>
          <input
            id={`${target}-year`}
            inputMode="numeric"
            type="text"
            value={value.year}
            onChange={(event) => onChange('year', event.target.value)}
            placeholder={yearPlaceholder}
            className="mt-1 min-h-11 w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-center text-base text-(--text-primary) focus:border-primary focus:outline-hidden"
            aria-label={`سال ${label}`}
          />
        </div>
        <div>
          <label htmlFor={`${target}-month`} className="text-xs text-(--text-muted)">
            ماه
          </label>
          <input
            id={`${target}-month`}
            inputMode="numeric"
            type="text"
            value={value.month}
            onChange={(event) => onChange('month', event.target.value)}
            placeholder="1"
            className="mt-1 min-h-11 w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-center text-base text-(--text-primary) focus:border-primary focus:outline-hidden"
            aria-label={`ماه ${label}`}
          />
        </div>
        <div>
          <label htmlFor={`${target}-day`} className="text-xs text-(--text-muted)">
            روز
          </label>
          <input
            id={`${target}-day`}
            inputMode="numeric"
            type="text"
            value={value.day}
            onChange={(event) => onChange('day', event.target.value)}
            placeholder="1"
            className="mt-1 min-h-11 w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-center text-base text-(--text-primary) focus:border-primary focus:outline-hidden"
            aria-label={`روز ${label}`}
          />
        </div>
      </div>
    </Card>
  );
}

export default function DateDifferencePage() {
  const [calendar, setCalendar] = useState<SupportedCalendar>('jalali');
  const [startDate, setStartDate] = useState<DateInputState>(EMPTY_DATE);
  const [endDate, setEndDate] = useState<DateInputState>(EMPTY_DATE);
  const { start, complete } = useToolFunnel(FUNNEL_METADATA);
  const dateInputsRef = useRef<HTMLDivElement>(null);
  const enteredBeforeHydration = useRef(false);

  useLayoutEffect(() => {
    const root = dateInputsRef.current;
    if (root) {
      const earlyStart = readDateInputs(root, 'start');
      const earlyEnd = readDateInputs(root, 'end');
      enteredBeforeHydration.current = [
        ...Object.values(earlyStart),
        ...Object.values(earlyEnd),
      ].some((value) => value.trim() !== '');
      setStartDate(earlyStart);
      setEndDate(earlyEnd);
    }
  }, []);

  const calculation = useMemo(() => {
    const parsedStart = parseDatePartsInput(startDate);
    const parsedEnd = parseDatePartsInput(endDate);
    const hasCompleteInput = isComplete(startDate) && isComplete(endDate);

    if (!parsedStart || !parsedEnd) {
      return { result: null, invalid: hasCompleteInput };
    }

    const gregorianStart = toGregorianDate(parsedStart, calendar);
    const gregorianEnd = toGregorianDate(parsedEnd, calendar);

    if (!gregorianStart || !gregorianEnd) {
      return { result: null, invalid: true };
    }

    try {
      const days = Math.abs(differenceInDays(gregorianStart, gregorianEnd));
      return {
        invalid: false,
        result: {
          days,
          weeks: Math.floor(days / 7),
          remainingDays: days % 7,
          approximateMonths: Math.floor(days / 30.44),
          approximateYears: Math.floor(days / 365.25),
        },
      };
    } catch {
      return { result: null, invalid: true };
    }
  }, [calendar, endDate, startDate]);

  useEffect(() => {
    if (calculation.result) {
      complete();
    }
  }, [calculation.result, complete]);

  const updateDate = (target: 'start' | 'end', fields: Partial<DateInputState>) => {
    if (!enteredBeforeHydration.current && Object.values(fields).some((part) => part?.trim())) {
      start();
    }
    const updater = target === 'start' ? setStartDate : setEndDate;
    updater((current) => ({ ...current, ...fields }));
  };

  const switchCalendar = (nextCalendar: SupportedCalendar) => {
    if (nextCalendar === calendar) {
      return;
    }
    setCalendar(nextCalendar);
    setStartDate(EMPTY_DATE);
    setEndDate(EMPTY_DATE);
  };

  return (
    <DateToolReady className="space-y-4">
      <section aria-labelledby="calendar-type-heading">
        <h2 id="calendar-type-heading" className="sr-only">
          نوع تقویم را انتخاب کنید
        </h2>
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-(--border-light) bg-(--surface-1) p-1">
          {(
            [
              ['jalali', 'تاریخ شمسی'],
              ['gregorian', 'تاریخ میلادی'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => switchCalendar(value)}
              aria-pressed={calendar === value}
              className={`min-h-11 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                calendar === value
                  ? 'bg-primary text-(--text-inverted)'
                  : 'text-(--text-secondary) hover:bg-(--surface-2)'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="space-y-3">
        <div ref={dateInputsRef} className="grid gap-4 md:grid-cols-2">
          <DateInputs
            target="start"
            label="تاریخ شروع"
            value={startDate}
            calendar={calendar}
            onChange={(field, value) => updateDate('start', { [field]: value })}
            onSetDate={(date) => updateDate('start', date)}
          />
          <DateInputs
            target="end"
            label="تاریخ پایان"
            value={endDate}
            calendar={calendar}
            onChange={(field, value) => updateDate('end', { [field]: value })}
            onSetDate={(date) => updateDate('end', date)}
          />
        </div>
        <p className="text-sm leading-7 text-(--text-secondary)">
          می‌توانید تاریخ کامل مثل{' '}
          <bdi dir="ltr">{calendar === 'jalali' ? '۱۴۰۵/۰۱/۱۱' : '2026-03-31'}</bdi> را در هر کادر
          بچسبانید. «امروز» بر اساس تاریخ دستگاه شماست. سال شمسی باید بین ۱ و ۳۱۷۷ باشد.
        </p>
      </div>

      {calculation.invalid ? (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-[rgb(var(--color-danger-rgb)/0.08)] px-4 py-3 text-sm text-danger"
        >
          تاریخ واردشده معتبر نیست. تعداد روزهای هر ماه و سال کبیسه را بررسی کنید.
        </p>
      ) : null}

      {calculation.result ? (
        <section className="space-y-3" aria-live="polite" aria-labelledby="date-result-heading">
          <h2 id="date-result-heading" className="text-lg font-bold text-(--text-primary)">
            نتیجه اختلاف دو تاریخ
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              {
                label: 'روز دقیق',
                value: calculation.result.days.toLocaleString('fa-IR'),
                icon: '📅',
              },
              {
                label: 'هفته کامل',
                value: calculation.result.weeks.toLocaleString('fa-IR'),
                icon: '📆',
              },
              {
                label: 'ماه تقریبی',
                value: calculation.result.approximateMonths.toLocaleString('fa-IR'),
                icon: '🗓️',
              },
              {
                label: 'سال تقریبی',
                value: calculation.result.approximateYears.toLocaleString('fa-IR'),
                icon: '⏳',
              },
            ].map((item) => (
              <Card key={item.label} className="p-4 text-center">
                <div className="mb-2 text-2xl" aria-hidden="true">
                  {item.icon}
                </div>
                <div className="text-2xl font-bold text-primary">{item.value}</div>
                <div className="mt-1 text-xs text-(--text-muted)">{item.label}</div>
              </Card>
            ))}
          </div>
          <dl className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--border-light) bg-(--surface-2) px-4 py-3 text-(--text-primary)">
            <dt className="text-sm font-medium">با احتساب روز شروع و پایان</dt>
            <dd className="text-lg font-bold tabular-nums">
              {(calculation.result.days + 1).toLocaleString('fa-IR')} روز
            </dd>
          </dl>
          <p className="text-sm text-(--text-muted)">
            معادل هفته: {calculation.result.weeks.toLocaleString('fa-IR')} هفته و{' '}
            {calculation.result.remainingDays.toLocaleString('fa-IR')} روز. مقادیر ماه و سال بر اساس
            میانگین تقویمی نمایش داده می‌شوند.
          </p>
        </section>
      ) : null}
    </DateToolReady>
  );
}
