'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  convertDuration,
  durationUnits,
  unitNames,
  yearNames,
  type DurationUnit,
  type YearBasis,
} from '@/features/date-tools/duration-converter';
import { useToolFunnel } from '@/shared/analytics/useToolFunnel';
import { useToast } from '@/shared/ui/toast-context';

const meta = { tool_id: 'duration-converter', category: 'date-tools' };
const field =
  'mt-1 min-h-12 w-full min-w-0 rounded-xl border border-(--border-light) bg-(--surface-1) px-1.5 text-base md:px-3 text-(--text-primary) focus-visible:outline-2 focus-visible:outline-primary';
const secondary =
  'min-h-11 rounded-xl border border-(--border-light) bg-(--surface-1) px-3 text-sm font-semibold text-primary hover:bg-(--bg-subtle)';
const subscribe = () => () => {};
const isVariable = (unit: DurationUnit) => unit === 'year' || unit === 'month';

function UnitSelect({
  label,
  value,
  onSelect,
  disabled,
}: {
  label: string;
  value: DurationUnit;
  onSelect: (unit: DurationUnit) => void;
  disabled: boolean;
}) {
  return (
    <label className="min-w-0 text-sm font-medium text-(--text-secondary)">
      {label}
      <select
        aria-label={label}
        className={field}
        value={value}
        disabled={disabled}
        onChange={(event) => onSelect(event.currentTarget.value as DurationUnit)}
      >
        {durationUnits.map((key) => (
          <option key={key} value={key}>
            {unitNames[key]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function DurationConverter() {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [from, setFrom] = useState<DurationUnit>('week');
  const [to, setTo] = useState<DurationUnit>('year');
  const [basis, setBasis] = useState<YearBasis>('mean');
  const [submitted, setSubmitted] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const { start, complete } = useToolFunnel(meta);
  const { showToast } = useToast();
  const result = submitted === null ? null : convertDuration(submitted, from, to, basis);
  const variable = isVariable(from) || isVariable(to);

  useEffect(() => {
    if (submitted !== null) {
      output.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [submitted]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) {
      return;
    }
    const value = input.current?.value ?? '';
    start();
    setSubmitted(value);
    if (convertDuration(value, from, to, basis).ok) {
      complete();
    } else {
      input.current?.focus();
    }
  }

  async function copy() {
    if (!result?.ok) {
      return;
    }
    const note = variable ? ` با مبنای ${yearNames[basis]}` : '';
    try {
      await navigator.clipboard.writeText(`${result.source} معادل ${result.answer}${note} است.`);
      showToast('کپی شد');
    } catch {
      showToast('کپی انجام نشد. متن نتیجه را انتخاب و کپی کنید.', 'error');
    }
  }

  return (
    <>
      <noscript>
        <p>
          برای تبدیل مقدار دلخواه جاوااسکریپت را فعال کنید. روش محاسبه و نمونه‌ها در ادامه آمده‌اند.
        </p>
      </noscript>
      <div className="space-y-3 [@media(scripting:none)]:hidden">
        <form
          onSubmit={submit}
          className="space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-1) p-3 shadow-sm md:p-5"
          noValidate
        >
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
            <label className="min-w-0 text-sm font-medium text-(--text-secondary)">
              مقدار زمان
              <input
                ref={input}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="مثلاً ۵۲"
                dir="ltr"
                className={`${field} text-right tabular-nums`}
                aria-invalid={result?.ok === false}
                aria-describedby={result?.ok === false ? 'duration-error' : undefined}
                onChange={() => {
                  start();
                  setSubmitted(null);
                }}
              />
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5 md:gap-2">
              <UnitSelect label="از واحد" value={from} onSelect={setFrom} disabled={!ready} />
              <button
                type="button"
                aria-label="جابه‌جایی واحدها"
                disabled={!ready}
                className="flex h-12 w-11 items-center justify-center rounded-xl bg-(--surface-2) text-2xl text-primary hover:bg-(--bg-subtle)"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
              >
                <span aria-hidden="true">⇄</span>
              </button>
              <UnitSelect label="به واحد" value={to} onSelect={setTo} disabled={!ready} />
            </div>
          </div>

          {variable ? (
            <label className="block text-sm font-medium text-(--text-secondary)">
              مبنای سال و ماه
              <select
                aria-label="مبنای سال و ماه"
                className={field}
                value={basis}
                disabled={!ready}
                onChange={(event) => setBasis(event.currentTarget.value as YearBasis)}
              >
                {Object.entries(yearNames).map(([key, label]) => (
                  <option key={key} value={key}>
                    {key === 'mean' ? 'میانگین (۳۶۵٫۲۴۲۵ روز)' : label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {result?.ok === false && (
            <p id="duration-error" role="alert" className="text-sm leading-7 text-(--color-error)">
              {result.message}
            </p>
          )}
          {/* Leave the bottom corners clear of the shell's floating controls on small screens. */}
          <div className="mx-7 flex gap-2 md:mx-0">
            <button
              type="submit"
              disabled={!ready}
              className="min-h-12 flex-1 rounded-xl bg-primary px-2 md:px-4 font-bold text-(--text-inverted) hover:bg-(--color-primary-hover) disabled:opacity-70"
            >
              تبدیل
            </button>
            <button
              type="button"
              className={secondary}
              disabled={!ready}
              onClick={() => {
                if (input.current) {
                  input.current.value = '';
                }
                setSubmitted(null);
                input.current?.focus();
              }}
            >
              پاک کردن
            </button>
          </div>
        </form>

        {result?.ok ? (
          <div
            ref={output}
            className="scroll-mb-24 space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-2) p-4 text-(--text-primary) [overflow-wrap:anywhere] md:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="min-w-0 select-text space-y-1"
              >
                <p className="text-sm text-(--text-secondary)">{result.source} معادل است با</p>
                <p className="text-xl font-bold leading-relaxed md:text-2xl">{result.answer}</p>
                {variable && from === 'week' ? (
                  <p className="text-sm leading-7">مدت بر حسب روز، {result.equivalents.day}</p>
                ) : null}
                {result.breakdown !== result.answer && result.breakdown !== result.source && (
                  <p className="text-sm leading-7">به تفکیک، {result.breakdown}</p>
                )}
                {variable ? (
                  <p className="text-xs leading-6 text-(--text-secondary)">
                    محاسبه بر اساس {yearNames[basis]} است. هر ماه یک‌دوازدهم سال است.
                  </p>
                ) : null}
              </div>
              <button type="button" className={secondary} onClick={copy}>
                کپی نتیجه
              </button>
            </div>
            <details className="border-t border-(--border-light) pt-2">
              <summary className="cursor-pointer py-2 text-sm font-semibold">
                معادل در واحدهای دیگر
              </summary>
              <ul className="grid gap-2 text-sm md:grid-cols-2">
                {durationUnits
                  .filter((key) => key !== from && key !== to)
                  .map((key) => (
                    <li key={key} className="rounded-lg bg-(--surface-1) px-3 py-2">
                      {result.equivalents[key]}
                    </li>
                  ))}
              </ul>
              <p className="mt-2 text-xs leading-6 text-(--text-secondary)">
                سال بر پایهٔ {yearNames[basis]} است. ماه برابر یک‌دوازدهم همین سال است.
              </p>
            </details>
          </div>
        ) : null}
      </div>
    </>
  );
}
