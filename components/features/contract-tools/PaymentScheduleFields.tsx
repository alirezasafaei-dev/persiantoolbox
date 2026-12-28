'use client';

import { Button } from '@/components/ui';
import Input from '@/shared/ui/Input';
import { toPersianDigits } from '@/lib/contract-tools/civil-date';
import {
  readSchedule,
  reconcileSchedule,
  type Schedule,
  type Installment,
} from '@/lib/contract-tools/payment-schedule';

type Props = {
  values: Record<string, string>;
  error: string | undefined;
  onChange: (value: string) => void;
};

export default function PaymentScheduleFields({ values, error, onChange }: Props) {
  const raw = values['paymentStructure'];
  const schedule = readSchedule(raw);
  const summary = reconcileSchedule(values);
  const commit = (next: Schedule) => onChange(JSON.stringify(next));
  function update(index: number, patch: Partial<Installment>) {
    if (!schedule) {
      return;
    }
    commit({
      ...schedule,
      rows: schedule.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    });
  }

  return (
    <fieldset
      id="paymentStructure"
      tabIndex={-1}
      aria-describedby={error ? 'paymentStructure-error' : 'paymentStructure-help'}
      className="min-w-0 space-y-4 rounded-lg border border-(--border-light) p-3 md:col-span-2 focus:outline-primary"
    >
      <legend className="px-2 text-sm font-bold">ساختار پرداخت</legend>
      <p className="text-sm leading-6 text-(--text-secondary)" id="paymentStructure-help">
        پیش‌پرداخت را دوباره در اقساط وارد نکنید. برای هر قسط یک مرحله و مبلغ به تومان بنویسید.
        درصدها از مبلغ کل محاسبه می‌شوند. در مرحله و موعد فقط نام رویداد یا تاریخ را بنویسید.
      </p>
      {schedule ? (
        <>
          {schedule.rows.map((row, index) => {
            const n = toPersianDigits(index + 1);
            return (
              <div key={index} className="grid gap-3 md:grid-cols-2 md:items-end">
                <Input
                  label={`مرحله قسط ${n}`}
                  value={row.milestone}
                  placeholder="مثلاً پایان اجرای سازه"
                  onChange={(event) => update(index, { milestone: event.target.value })}
                />
                <Input
                  label={`مبلغ قسط ${n} (تومان)`}
                  inputMode="numeric"
                  value={row.amount}
                  onChange={(event) => update(index, { amount: event.target.value })}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    commit({
                      ...schedule,
                      rows: schedule.rows.filter((_, i) => i !== index),
                    })
                  }
                >
                  حذف قسط {n}
                </Button>
              </div>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              commit({
                ...schedule,
                rows: [...schedule.rows, { milestone: '', amount: '' }],
              })
            }
          >
            افزودن قسط
          </Button>
          {summary.remaining !== null && (
            <p role="status" className="text-sm">
              مانده برای تسویه {toPersianDigits(summary.remaining)} تومان
            </p>
          )}
          {summary.remaining !== 0 || schedule.balanceDue ? (
            <Input
              label="موعد پرداخت مانده"
              placeholder="مثلاً تحویل نهایی"
              value={schedule.balanceDue}
              onChange={(event) => commit({ ...schedule, balanceDue: event.target.value })}
            />
          ) : null}
          {summary.lines.length > 0 && (
            <ul className="space-y-2 text-sm leading-7 wrap-anywhere">
              {summary.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <p>
            متن قبلی قابل محاسبه نیست. پیش از جایگزینی، آن را بررسی و در صورت نیاز کپی کنید. ساختار
            جدید فقط با ذخیره پیش‌نویس روی دستگاه جایگزین می‌شود.
          </p>
          <blockquote className="whitespace-pre-wrap wrap-anywhere">{raw}</blockquote>
          <Button
            type="button"
            variant="secondary"
            onClick={() => commit({ version: 1, rows: [], balanceDue: '' })}
          >
            تنظیم دوباره برنامه پرداخت
          </Button>
        </>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger" id="paymentStructure-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
