'use client';

import DateToolReady from './DateToolReady';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { lookupHoliday } from '@/features/date-tools/holidays';
import { parseDatePartsInput } from '@/features/date-tools/date-tools.logic';

export default function HolidayCheckerPage() {
  const [mode, setMode] = useState<'jalali' | 'islamic'>('jalali');
  const [parts, setParts] = useState({ year: '', month: '', day: '' });
  const complete = Object.values(parts).every((p) => p.trim());
  const parsed = parseDatePartsInput(parts);
  const result = complete
    ? parsed
      ? lookupHoliday(mode, parsed)
      : { kind: 'invalid' as const }
    : null;
  const format = (d: { year: number; month: number; day: number }) =>
    `${d.year}/${String(d.month).padStart(2, '0')}/${String(d.day).padStart(2, '0')}`;
  return (
    <DateToolReady className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">بررسی تعطیلات رسمی</h1>
        <p className="mt-4 text-(--text-muted)">
          بررسی تقویم رسمی منتشرشده برای سال‌های شمسی ۱۴۰۴، ۱۴۰۵ و ۱۴۰۶، با تاریخ شمسی یا قمری.
          تعطیلی‌های موردی و اعلام‌های بعدی در این ابزار به‌روز نمی‌شوند.
        </p>
      </section>
      <div className="flex flex-wrap gap-2">
        {(['jalali', 'islamic'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setParts({ year: '', month: '', day: '' });
            }}
            className={`min-h-11 px-4 py-2 rounded-full text-sm font-semibold ${mode === value ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
          >
            {value === 'jalali' ? 'تاریخ شمسی' : 'تاریخ قمری'}
          </button>
        ))}
      </div>
      <Card className="p-4 sm:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-(--text-primary)">
          {mode === 'jalali' ? 'تاریخ شمسی' : 'تاریخ قمری'}
        </h2>
        <div className="grid gap-2 sm:gap-4 grid-cols-3">
          {(
            [
              ['year', 'سال', mode === 'jalali' ? '۱۴۰۵' : '۱۴۴۷'],
              ['month', 'ماه', '۱'],
              ['day', 'روز', '۱'],
            ] as const
          ).map(([key, label, placeholder]) => (
            <div key={key} className="min-w-0">
              <label htmlFor={`hc-${key}`} className="text-sm text-(--text-muted)">
                {label}
              </label>
              <input
                id={`hc-${key}`}
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={parts[key]}
                placeholder={placeholder}
                onChange={(e) => setParts({ ...parts, [key]: e.target.value })}
                className="min-h-11 w-full min-w-0 mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2 sm:p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
              />
            </div>
          ))}
        </div>
      </Card>
      {result ? (
        <Card className="p-4 sm:p-6 space-y-3">
          <h3 className="text-lg font-semibold">نتیجه</h3>
          <div aria-live="polite" role="status" className="space-y-3">
            {result.kind === 'invalid' ? (
              <p className="text-danger">تاریخ واردشده معتبر نیست. سال، ماه و روز را بررسی کنید.</p>
            ) : result.kind === 'unknown' ? (
              <p>اطلاعات تقویم رسمی برای این تاریخ در دسترس نیست؛ وضعیت تعطیلی نامشخص است.</p>
            ) : (
              <>
                {result.titles.length > 0 ? (
                  <>
                    <p className="font-bold text-warning">تعطیل رسمی در تقویم منتشرشده</p>
                    <ul className="list-disc list-inside">
                      {result.titles.map((title) => (
                        <li key={title}>{title}</li>
                      ))}
                    </ul>
                  </>
                ) : result.friday ? (
                  <p className="font-bold">جمعه (تعطیل هفتگی)</p>
                ) : (
                  <p className="font-bold text-success">در تقویم رسمی منتشرشده، تعطیل نیست.</p>
                )}
                {result.friday && result.titles.length > 0 ? (
                  <p>هم‌زمان با جمعه (تعطیل هفتگی)</p>
                ) : null}
                <dl className="grid gap-2 text-sm">
                  <div>
                    شمسی: <bdi>{format(result.jalali)}</bdi>
                  </div>
                  <div>
                    قمری: <bdi>{format(result.islamic)}</bdi>
                  </div>
                  <div>
                    میلادی: <bdi>{result.gregorian}</bdi>
                  </div>
                </dl>
                <p className="text-sm">
                  منبع:{' '}
                  <a className="underline" href={result.source} target="_blank" rel="noreferrer">
                    تقویم رسمی {result.jalali.year}، مرکز تقویم دانشگاه تهران
                  </a>
                </p>
              </>
            )}
          </div>
        </Card>
      ) : null}
    </DateToolReady>
  );
}
