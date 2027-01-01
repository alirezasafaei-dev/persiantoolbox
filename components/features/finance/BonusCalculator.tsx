'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';

import { payrollAmount } from '@/features/salary/payroll-input';
import { annualAward, yearDays } from '@/features/salary/labour-estimates';
export default function BonusCalculator({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeading = headingLevel === 1 ? 'h2' : 'h3';
  const [salary, setSalary] = useState('');
  const [benefits, setBenefits] = useState('');
  const [workDays, setWorkDays] = useState(String(yearDays));

  const monthly = payrollAmount(salary);
  const ben = payrollAmount(benefits, true);
  const days = payrollAmount(workDays);
  const result =
    monthly !== null && ben !== null && days !== null && days <= yearDays
      ? annualAward(monthly + ben, days)
      : null;
  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <Heading className="text-lg font-bold text-(--text-primary)">محاسبه عیدانه و پاداش</Heading>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="bonus-salary"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              آخرین مزد ماهانه (تومان)
            </label>
            <input
              id="bonus-salary"
              type="text"
              inputMode="numeric"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="مثال: ۱۰,۰۰۰,۰۰۰"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="bonus-benefits"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              مزایای ثابت به تبع شغل (تومان)
            </label>
            <input
              id="bonus-benefits"
              type="text"
              inputMode="numeric"
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
              placeholder="مثال: ۲,۰۰۰,۰۰۰"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="bonus-days"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              روزهای کارکرد در سال ۱۴۰۵
            </label>
            <input
              id="bonus-days"
              type="text"
              inputMode="numeric"
              value={workDays}
              onChange={(e) => setWorkDays(e.target.value)}
              placeholder="مثال: ۳۶۵"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
        </div>
        <p className="text-sm text-(--text-secondary)">
          برآورد ناخالص سال ۱۴۰۵ برای کارگران مشمول قانون کار است. مزد ۳۰ روزه را وارد کنید. مزایای
          رفاهی و مبلغی را که در مزد وارد کرده‌اید دوباره اضافه نکنید. عیدی سال کامل برابر ۶۰ روز
          مزد تا سقف ۹۰ روز حداقل مزد است. برای کارکرد ناقص، مبلغ سال کامل به نسبت روزهای کارکرد
          برآورد می‌شود. عرف بیشتر کارگاه لحاظ نشده است.
        </p>
        {salary !== '' && !result && (
          <p role="alert">
            مزد مثبت، مزایای نامنفی و ۱ تا ۳۶۵ روز کارکرد را با عدد صحیح وارد کنید.
          </p>
        )}
      </Card>

      {result !== null && (
        <Card className="p-6 space-y-3">
          <div role="region" aria-label="نتایج محاسبه" aria-live="polite">
            <SectionHeading className="font-bold">عیدی و پاداش دوره</SectionHeading>
            <p>سقف سال کامل: {formatMoneyFa(result.ceiling)} تومان</p>
            <p>عیدی سال کامل پس از اعمال سقف: {formatMoneyFa(result.fullYear)} تومان</p>
            <p className="font-bold text-primary">
              عیدی متناسب با کارکرد: {formatMoneyFa(result.annualBonus)} تومان
            </p>
          </div>
          <SaveScenarioButton
            tool="bonus-calculator"
            title={`عیدی ${days} روز`}
            summary={`عیدی دوره: ${formatMoneyFa(result.annualBonus)} تومان`}
            input={{ salary: monthly, benefits: ben, days }}
            output={result}
            disabled={monthly === null}
          />
        </Card>
      )}
    </div>
  );
}
