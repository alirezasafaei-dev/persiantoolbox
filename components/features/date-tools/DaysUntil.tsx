'use client';

import DateToolReady from './DateToolReady';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  getUtcDateParts,
  getWeekdayName,
  type DateParts,
} from '@/features/date-tools/date-tools.logic';
import {
  countdown,
  jalaliDay,
  parseTarget,
  tehranToday,
  yearBoundaries,
  type CountdownCalendar,
} from '@/features/date-tools/days-until';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '@/shared/analytics/events';
import { useToast } from '@/shared/ui/toast-context';

const meta = { tool_id: 'days-until', category: 'date-tools' };
const number = (n: number) => n.toLocaleString('fa-IR');
const part = (n: number) =>
  n.toLocaleString('fa-IR', { useGrouping: false, minimumIntegerDigits: 2 });
const format = (date: DateParts) => [date.year, date.month, date.day].map(part).join('/');

function subscribe(onChange: () => void) {
  // Wake on minute boundaries so a foreground tab rolls over at Tehran midnight.
  let timer: number;
  function schedule() {
    timer = window.setTimeout(refresh, 60_000 - (Date.now() % 60_000));
  }
  function refresh() {
    window.clearTimeout(timer);
    schedule();
    onChange();
  }
  schedule();
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener('pageshow', refresh);
  };
}

function resultText(days: number) {
  if (days === 0) {
    return 'تاریخ مقصد امروز است';
  }
  return `${number(Math.abs(days))} روز ${days > 0 ? 'مانده' : 'گذشته'}`;
}

export default function DaysUntil({ initialDate }: { initialDate: string }) {
  const browserDay = useSyncExternalStore<string | null>(subscribe, tehranToday, () => null);
  const snapshot = browserDay ?? initialDate;
  const today = getUtcDateParts(new Date(`${snapshot}T00:00:00Z`));
  const [calendar, setCalendar] = useState<CountdownCalendar>('jalali');
  const [target, setTarget] = useState<DateParts | null>(null);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const completed = useRef(false);
  const { showToast } = useToast();
  const isPersian = calendar === 'jalali';
  const bounds = yearBoundaries(today, calendar);
  const result = target && countdown(today, target);
  const targetDate = target && (isPersian ? jalaliDay(target) : target);

  useEffect(() => {
    // Reveal the answer after a submission, never on a background clock update.
    const node = answer.current;
    if (target && node && node.getBoundingClientRect().bottom > window.innerHeight - 80) {
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [target]);

  function start() {
    if (!started.current) {
      started.current = true;
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_START, meta);
    }
  }

  function clearResult() {
    setInvalid(false);
    setTarget(null);
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    start();
    const date = parseTarget(input.current?.value ?? '', calendar);
    setInvalid(!date);
    setTarget(date);
    if (!date) {
      input.current?.focus();
    } else if (!completed.current) {
      completed.current = true;
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, meta);
    }
  }

  async function copy() {
    if (!targetDate || !result) {
      return;
    }
    try {
      await navigator.clipboard.writeText(
        `امروز به وقت تهران ${format(bounds.today)}، تاریخ مقصد ${format(targetDate)} (${isPersian ? 'شمسی' : 'میلادی'})، ${resultText(result.days)}.`,
      );
      showToast('کپی شد');
    } catch {
      showToast('کپی انجام نشد. متن نتیجه را انتخاب و کپی کنید.', 'error');
    }
  }

  return (
    <DateToolReady className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--text-secondary)">
          امروز به وقت تهران{' '}
          <time dateTime={snapshot} className="font-bold text-(--text-primary)" dir="ltr">
            {format(bounds.today)}
          </time>
        </p>
        <div
          role="group"
          aria-label="نوع تقویم"
          className="flex w-full rounded-xl border border-(--border-light) bg-(--surface-2) p-1 sm:w-auto [@media(scripting:none)]:hidden"
        >
          {(['jalali', 'gregorian'] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              disabled={!browserDay}
              aria-pressed={mode === calendar}
              onClick={() => {
                if (mode === calendar) {
                  return;
                }
                clearResult();
                setCalendar(mode);
              }}
              className="min-h-11 flex-1 rounded-lg px-5 text-sm font-bold text-(--text-secondary) aria-pressed:bg-(--color-primary) aria-pressed:text-(--surface-1)"
            >
              {mode === 'jalali' ? 'شمسی' : 'میلادی'}
            </button>
          ))}
        </div>
      </div>
      <form onSubmit={calculate} className="space-y-3 [@media(scripting:none)]:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 grow basis-40">
            <label
              htmlFor="countdown-target"
              className="mb-1.5 block text-sm font-bold text-(--text-primary)"
            >
              تاریخ مقصد
            </label>
            <input
              id="countdown-target"
              ref={input}
              key={calendar}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              enterKeyHint="done"
              aria-invalid={invalid}
              aria-describedby={invalid ? 'countdown-hint countdown-error' : 'countdown-hint'}
              placeholder={isPersian ? '۱۴۰۵/۰۱/۱۱' : '2026-03-31'}
              className="min-h-12 w-full rounded-xl border border-(--border-light) bg-(--surface-1) px-3 text-center text-base tabular-nums text-(--text-primary) aria-invalid:border-red-500"
              onChange={() => {
                start();
                clearResult();
              }}
            />
          </div>
          <button
            type="submit"
            disabled={!browserDay}
            className="min-h-12 flex-auto rounded-xl bg-(--color-primary) px-5 font-bold text-(--surface-1) transition-colors hover:bg-(--color-primary-hover) disabled:opacity-70 sm:flex-none sm:px-8"
          >
            محاسبه
          </button>
        </div>
        <p className="text-sm leading-6 text-(--text-muted)" id="countdown-hint">
          سال، ماه و روز را به‌ترتیب بنویسید. هشت رقم بدون جداکننده هم پذیرفته می‌شود، مثل{' '}
          <bdi dir="ltr">{isPersian ? '۱۴۰۵۰۱۱۱' : '20260331'}</bdi>.
        </p>
        {invalid ? (
          <p
            role="alert"
            id="countdown-error"
            className="text-sm leading-7 text-red-700 dark:text-red-300"
          >
            تاریخ {isPersian ? 'شمسی' : 'میلادی'} معتبر نیست. سال را بین ۱۰۰۰ و{' '}
            {isPersian ? '۳۱۷۷' : '۹۹۹۹'} بنویسید و تعداد روزهای ماه را بررسی کنید.
          </p>
        ) : null}
      </form>
      <noscript>
        <p>برای وارد کردن تاریخ دلخواه، جاوااسکریپت مرورگر را فعال کنید.</p>
      </noscript>
      <div
        role="status"
        aria-atomic="true"
        className="scroll-mt-24 scroll-mb-24 rounded-xl empty:hidden"
        ref={answer}
        tabIndex={-1}
      >
        {result && targetDate && target ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--border-light) bg-(--surface-1) p-4 shadow-subtle">
            <div className="space-y-1">
              <p className="text-sm text-(--text-secondary)">
                {getWeekdayName(target)}، <bdi dir="ltr">{format(targetDate)}</bdi>
              </p>
              <p className="text-2xl font-black text-(--color-info)">{resultText(result.days)}</p>
              {result.weeks > 0 && (
                <p className="text-sm text-(--text-secondary)">
                  معادل {number(result.weeks)} هفته
                  {result.remainder > 0 && ` و ${number(result.remainder)} روز`}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={copy}
              className="min-h-11 rounded-lg border border-(--border-light) px-4 text-sm font-semibold text-(--color-info)"
            >
              کپی نتیجه
            </button>
          </div>
        ) : null}
      </div>
      <section aria-labelledby="year-boundaries" className="space-y-3">
        <h2 id="year-boundaries" className="text-lg! font-bold text-(--text-primary)">
          پایان سال و آغاز سال بعد
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { label: isPersian ? 'تا آخرین روز اسفند' : 'تا ۳۱ دسامبر', ...bounds.last },
            { label: isPersian ? 'تا اول فروردین' : 'تا اول ژانویه', ...bounds.next },
          ].map(({ label, date, days }) => (
            <dl
              key={label}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--border-light) bg-(--surface-1) p-4"
            >
              <dt className="text-sm font-bold text-(--text-primary)">
                {label}
                <bdi
                  dir="ltr"
                  className="mt-1 block text-right text-xs font-normal text-(--text-secondary)"
                >
                  {format(date)}
                </bdi>
              </dt>
              <dd className="text-xl font-black tabular-nums text-(--color-info)">
                {days === 0 ? 'امروز' : `${number(days)} روز`}
              </dd>
            </dl>
          ))}
        </div>
        <p className="text-sm leading-7 text-(--text-secondary)">
          امروز شمرده نمی‌شود. فاصله تا اولین روز سال بعد، یک روز بیشتر از فاصله تا آخرین روز امسال
          است.
        </p>
      </section>
    </DateToolReady>
  );
}
