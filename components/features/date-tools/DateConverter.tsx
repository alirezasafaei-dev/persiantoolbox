'use client';

import DateToolReady from './DateToolReady';

import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent } from 'react';
import {
  convertDate,
  getWeekdayName,
  gregorianToJalali,
  parseDatePartsInput,
  splitDateInput,
  type DateParts,
  type DatePartsInput,
} from '@/features/date-tools/date-tools.logic';
import { tehranToday } from '@/features/date-tools/days-until';
import { useToolFunnel } from '@/shared/analytics/useToolFunnel';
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

type Calendar = 'jalali' | 'gregorian';
const labels = { year: 'سال', month: 'ماه', day: 'روز' };
const fields = ['year', 'month', 'day'] as const;
const empty = { year: '', month: '', day: '' };
const metadata = { tool_id: 'shamsi-gregorian', category: 'date-tools' };

function formatDate(date: DateParts, separator: string) {
  return fields
    .map((key) => String(date[key]).padStart(key === 'year' ? 4 : 2, '0'))
    .join(separator);
}

function convert(input: DatePartsInput, from: Calendar) {
  if (
    input.year.trim().length > 4 ||
    input.month.trim().length > 2 ||
    input.day.trim().length > 2
  ) {
    return null;
  }
  const parsed = parseDatePartsInput(input);
  if (!parsed) {
    return null;
  }
  const to = from === 'jalali' ? 'gregorian' : 'jalali';
  const result = convertDate({ date: parsed, from, to });
  if (!result.ok) {
    return result;
  }
  const date = result.data;
  const months = to === 'jalali' ? persianMonths : gregorianMonths;
  const weekday = getWeekdayName(to === 'gregorian' ? date : parsed);
  return {
    ok: true as const,
    label: `${weekday}، ${date.day.toLocaleString('fa-IR')} ${
      months[date.month - 1]
    } ${date.year.toLocaleString('fa-IR', { useGrouping: false })}`,
    numeric: formatDate(date, to === 'jalali' ? '/' : '-'),
  };
}

export default function DateConverterPage() {
  const { showToast } = useToast();
  const { start, complete } = useToolFunnel(metadata);
  const [from, setFrom] = useState<Calendar>('jalali');
  const [drafts, setDrafts] = useState({ jalali: empty, gregorian: empty });
  const inputs = useRef<HTMLDivElement>(null);
  const jalali = from === 'jalali';
  const name = jalali ? 'شمسی' : 'میلادی';
  const prefix = jalali ? 'shamsi' : 'greg';
  const input = drafts[from];
  const result = convert(input, from);
  const answer = result?.ok ? result.numeric : null;
  const filled = fields.every((field) => input[field].trim());
  const invalid = !answer && (filled || input.year.trim().length > 4);
  const example = jalali ? '۱۴۰۳۰۱۰۱' : '20240320';

  useLayoutEffect(() => {
    // Keep a date typed while the server-rendered form was waiting for hydration.
    const read = (key: string) =>
      inputs.current?.querySelector<HTMLInputElement>(`#shamsi-${key}`)?.value ?? '';
    const draft = { year: read('year'), month: read('month'), day: read('day') };
    if (draft.year || draft.month || draft.day) {
      setDrafts({ jalali: splitDateInput(draft.year) ?? draft, gregorian: empty });
    }
  }, []);

  useEffect(() => {
    if (answer) {
      complete();
    }
  }, [answer, complete]);

  function update(next: DatePartsInput) {
    if (fields.some((field) => next[field].trim())) {
      start();
    }
    setDrafts((prev) => ({ ...prev, [from]: next }));
  }

  function change(field: keyof DatePartsInput, value: string) {
    // A two-digit day avoids committing a partially typed date such as 1403/01/1_.
    const full = field === 'year' ? splitDateInput(value) : null;
    update(full?.day.length === 2 ? full : { ...input, [field]: value });
  }

  function commitShortDate() {
    const full = splitDateInput(input.year);
    if (full) {
      update(full);
    }
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const full = splitDateInput(event.clipboardData.getData('text/plain'));
    if (!full) {
      return;
    }
    event.preventDefault();
    update(full);
  }

  function today() {
    const parts = splitDateInput(tehranToday());
    const date = parts && parseDatePartsInput(parts);
    if (!date) {
      return;
    }
    const value = jalali ? gregorianToJalali(date.year, date.month, date.day) : date;
    update({ year: String(value.year), month: String(value.month), day: String(value.day) });
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      showToast('کپی شد');
    } catch {
      showToast('کپی انجام نشد. تاریخ عددی را انتخاب و کپی کنید.', 'error');
    }
  }

  return (
    <DateToolReady className="space-y-4">
      <h1 className="text-xl! font-bold leading-relaxed! text-(--text-primary) sm:text-3xl!">
        تبدیل تاریخ شمسی و میلادی
      </h1>
      <div className="section-surface space-y-2 p-3! sm:space-y-4 sm:p-5!">
        <div role="group" aria-label="جهت تبدیل" className="grid grid-cols-2 gap-2">
          {(['jalali', 'gregorian'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={from === option}
              className="min-h-11 rounded-xl border border-(--border-light) px-1 text-sm font-semibold text-(--text-primary) aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-(--text-inverted)"
              onClick={() => setFrom(option)}
            >
              {option === 'jalali' ? 'شمسی به میلادی' : 'میلادی به شمسی'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-base! font-semibold text-(--text-primary)">تاریخ {name}</h2>
          <button
            type="button"
            className="min-h-11 text-sm font-semibold text-primary"
            onClick={today}
          >
            امروز به وقت تهران
          </button>
        </div>
        <div ref={inputs} className="grid grid-cols-[1.4fr_1fr_1fr] gap-2 sm:gap-4">
          {fields.map((field) => (
            <label key={field} className="min-w-0 text-sm text-(--text-secondary)">
              {labels[field]}
              <input
                id={`${prefix}-${field}`}
                aria-label={`${labels[field]} ${name}`}
                aria-describedby={invalid ? 'converter-help converter-error' : 'converter-help'}
                aria-invalid={invalid}
                type="text"
                inputMode="numeric"
                dir="ltr"
                autoComplete="off"
                className="mt-1 min-h-12 w-full rounded-xl border border-(--border-light) bg-(--surface-1) p-2 text-center text-base tabular-nums text-(--text-primary) focus:border-primary"
                value={input[field]}
                placeholder={
                  (jalali
                    ? { year: '۱۴۰۳', month: '۰۱', day: '۰۱' }
                    : { year: '2024', month: '03', day: '20' })[field]
                }
                onChange={(e) => change(field, e.target.value)}
                onBlur={field === 'year' ? commitShortDate : undefined}
                onPaste={paste}
              />
            </label>
          ))}
        </div>
        {invalid ? (
          <p id="converter-error" role="alert" className="text-sm leading-6 text-danger">
            {result && !result.ok && result.error.code === 'OUT_OF_JALALI_RANGE'
              ? result.error.message
              : 'تاریخ واردشده معتبر نیست. سال، ماه و روز را بررسی کنید.'}
          </p>
        ) : null}
        <div aria-live="polite" aria-atomic="true" className="empty:hidden">
          {result?.ok ? (
            <div className="rounded-xl border border-success/30 bg-[rgb(var(--color-success-rgb)/0.05)] p-3 text-center sm:text-start">
              <h2 className="text-sm! font-semibold text-(--text-secondary)">
                تاریخ {jalali ? 'میلادی' : 'شمسی'}
              </h2>
              <p className="my-1 text-lg font-bold text-(--text-primary)">{result.label}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <bdi
                  dir="ltr"
                  className="select-all font-mono text-lg font-bold text-(--text-primary)"
                >
                  {result.numeric}
                </bdi>
                <button
                  type="button"
                  className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-(--text-inverted)"
                  onClick={() => void copy(result.numeric)}
                >
                  کپی
                </button>
              </div>
            </div>
          ) : null}
        </div>
        <p id="converter-help" className="text-sm leading-6 text-(--text-secondary)">
          تاریخ کامل را در هر کادر بچسبانید یا ۸ رقم مثل <bdi dir="ltr">{example}</bdi> را در کادر
          سال بنویسید.
        </p>
      </div>
    </DateToolReady>
  );
}
