'use client';

import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import {
  estimateRetirement,
  retirementFields,
  type RetirementField,
  type RetirementForm,
} from '@/features/finance/retirement';
import { formatMoneyFa } from '@/shared/utils/numbers';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';

const initial: RetirementForm = {
  'current-age': '30',
  'retirement-age': '60',
  'current-salary': '15000000',
  'annual-increase': '15',
  'contribution-rate': '7',
  'insured-years': '',
  'insured-months': '0',
  'insured-average': '',
};

function Amount({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 space-y-2 rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
      <p className="text-sm text-(--text-secondary)">{label}</p>
      <p className="text-xl font-bold text-(--text-primary) wrap-anywhere">
        {formatMoneyFa(value)} تومان
      </p>
    </div>
  );
}

export default function RetirementCalculator({ showTitle = true }: { showTitle?: boolean } = {}) {
  const [form, setForm] = useState(initial);
  const [calculation, setCalculation] = useState<ReturnType<typeof estimateRetirement> | null>(
    null,
  );
  const result = calculation?.ok ? calculation.result : null;
  const error = calculation && !calculation.ok ? calculation : null;

  function field(id: RetirementField, mode: 'numeric' | 'decimal' = 'numeric') {
    const invalid = error?.field === id;
    return (
      <div className="min-w-0">
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-(--text-primary)">
          {retirementFields[id]}
        </label>
        <input
          id={id}
          inputMode={mode}
          dir="ltr"
          autoComplete="off"
          value={form[id]}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'retirement-error' : undefined}
          className="min-h-11 w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-3 py-2 text-start text-(--text-primary)"
          onChange={(event) => {
            const value = event.currentTarget.value;
            setForm((previous) => ({ ...previous, [id]: value }));
            setCalculation(null);
          }}
        />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {showTitle ? (
        <h2 className="text-2xl font-bold text-(--text-primary)">محاسبه حقوق بازنشستگی</h2>
      ) : null}
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const next = estimateRetirement(form);
          setCalculation(next);
          if (!next.ok) {
            document.getElementById(next.field)?.focus();
          }
        }}
      >
        <Card className="space-y-4 p-4 sm:p-6">
          <fieldset className="min-w-0 space-y-3">
            <legend className="font-bold">پیش‌بینی حق بیمه</legend>
            <p className="text-sm text-(--text-secondary)">
              مقادیر اولیه نمونه‌اند. سن را به سال کامل از ۱ تا ۱۲۰ وارد کنید. برای مبلغ و درصد،
              حداکثر دو رقم اعشار بنویسید.
            </p>
            <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {field('current-age')}
              {field('retirement-age')}
              {field('current-salary', 'decimal')}
              {field('annual-increase', 'decimal')}
              {field('contribution-rate', 'decimal')}
            </div>
            <p className="text-sm text-(--text-secondary)">
              سال اول با حقوق فعلی محاسبه می‌شود. از ابتدای سال دوم حقوق سالانه رشد می‌کند. نرخ حق
              بیمه در کل دوره ثابت است.
            </p>
          </fieldset>
          <fieldset className="min-w-0 space-y-3 border-t border-(--border-light) pt-3">
            <legend className="font-bold">اطلاعات بیمه برای مستمری پایه (اختیاری)</legend>
            <p className="text-sm text-(--text-secondary)">
              کل سابقه پرداخت حق بیمه را تا زمان مورد نظر وارد کنید. فاصلهٔ دو سن به سابقه اضافه
              نمی‌شود. برای میانگین، مجموع مزد مشمول بیمه در ۲۴ ماه آخر پرداخت را بر ۲۴ تقسیم کنید.
            </p>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              {field('insured-years')}
              {field('insured-months')}
              <div className="sm:col-span-2">{field('insured-average', 'decimal')}</div>
            </div>
          </fieldset>
          {error ? (
            <p id="retirement-error" role="alert" className="text-sm text-danger">
              {error.message}
            </p>
          ) : null}
          <Button type="submit" className="w-full">
            محاسبه کن
          </Button>
        </Card>
      </form>
      {result ? (
        <section aria-label="نتایج محاسبه" aria-live="polite" className="space-y-4">
          <h3 className="font-bold">برآورد دورهٔ {result.years.toLocaleString('fa-IR')} ساله</h3>
          <div className="grid gap-3 md:grid-cols-3">
            <Amount label="حق بیمه ماهانه سال اول" value={result.monthlyContribution} />
            <Amount label="مجموع حق بیمه پرداختی" value={result.totalContributions} />
            <Amount label="حقوق ماهانه سال آخر دوره" value={result.finalSalary} />
          </div>
          {result.monthlyPension === null ? (
            <p>برای برآورد مستمری پایه، سابقه پرداخت و میانگین مزد مشمول بیمه را وارد کنید.</p>
          ) : (
            <Card className="space-y-3 p-4">
              <Amount label="برآورد مستمری پایه ماهانه" value={result.monthlyPension} />
              <p>
                میانگین مزد مشمول بیمه × سنوات بیمه‌پردازی ÷ ۳۰. سقف پایه معادل ۳۵ سی‌ام میانگین
                است.
              </p>
              {(result.insuredMonths ?? 0) > 420 && <p>سقف ۳۵ سال در فرمول پایه اعمال شد.</p>}
              <p>
                این برآورد شرایط احراز بازنشستگی را بررسی نمی‌کند. حداقل مستمری، تعدیلات قانونی و
                موارد خاص در آن لحاظ نشده‌اند. مبلغ نهایی را سازمان تأمین اجتماعی تعیین می‌کند.
              </p>
            </Card>
          )}
          <p className="text-sm text-(--text-muted)">
            مبالغ پس از محاسبه به نزدیک‌ترین تومان گرد شده‌اند.
          </p>
          <SaveScenarioButton
            tool="retirement-calculator"
            title={`برآورد بازنشستگی از ${form['current-age']} تا ${form['retirement-age']} سالگی`}
            summary={`جمع حق بیمه: ${formatMoneyFa(result.totalContributions)} تومان${
              result.monthlyPension === null
                ? ''
                : ` | برآورد مستمری پایه: ${formatMoneyFa(result.monthlyPension)} تومان`
            }`}
            input={{ ...form }}
            output={{ ...result }}
          />
        </section>
      ) : null}
      <a
        href="https://ssor.ir/i/%D8%A8%D8%AE%D8%B4%D9%86%D8%A7%D9%85%D9%87%20%D9%87%D8%A7%DB%8C%20%D8%AA%D9%86%D9%82%DB%8C%D8%AD/Bakhshname%20bazneshastegi%28Final%29.pdf#page=13"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block text-sm text-primary underline"
      >
        بخشنامه بازنشستگی سازمان تأمین اجتماعی، بندهای ۳‌ـ۱ و ۳‌ـ۲ (PDF)
      </a>
    </div>
  );
}
