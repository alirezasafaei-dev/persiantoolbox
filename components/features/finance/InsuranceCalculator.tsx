'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';

import { estimatePayrollInsurance } from '@/features/salary/payroll-deductions';
import { payrollAmount } from '@/features/salary/payroll-input';

export default function InsuranceCalculator({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeading = headingLevel === 1 ? 'h2' : 'h3';
  const [salary, setSalary] = useState('');
  const [benefits, setBenefits] = useState('');

  const gross = payrollAmount(salary);
  const ben = payrollAmount(benefits, true);
  const result = gross !== null && ben !== null ? estimatePayrollInsurance(gross + ben) : null;
  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <Heading className="text-lg font-bold text-(--text-primary)">محاسبه بیمه</Heading>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="ins-salary"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              حقوق پایه (تومان)
            </label>
            <input
              id="ins-salary"
              type="text"
              inputMode="numeric"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="مثال: ۱۰,۰۰۰,۰۰۰"
              aria-label="حقوق پایه"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="ins-benefits"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              مزایای مشمول بیمه (تومان)
            </label>
            <input
              id="ins-benefits"
              type="text"
              inputMode="numeric"
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
              placeholder="مثال: ۲,۰۰۰,۰۰۰"
              aria-label="مزایا"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
        </div>
        <p className="text-sm text-(--text-secondary)">
          برآورد سال ۱۴۰۵ برای کارگر مشمول بیمه بیکاری در ماه ۳۰ روزه است. فقط حقوق و مزایای مشمول
          بیمه را وارد کنید. حداقل دستمزد به‌صورت خودکار اعمال نمی‌شود.
        </p>
        {((salary !== '' && gross === null) || ben === null) && (
          <p role="alert">حقوق باید عدد صحیح مثبت و مزایا عدد صحیح نامنفی به تومان باشد.</p>
        )}
      </Card>

      {result ? (
        <div
          className="grid gap-4 md:grid-cols-2"
          role="region"
          aria-label="نتایج محاسبه"
          aria-live="polite"
        >
          <Card className="p-6 space-y-3">
            <SectionHeading className="text-base font-bold text-(--text-primary)">
              سهم کارگر
            </SectionHeading>
            <div className="space-y-2 text-sm">
              <p>۷٪ از مبلغ مشمول</p>
              <div className="flex flex-wrap gap-2 justify-between">
                <span className="font-bold text-(--text-primary)">جمع سهم کارگر</span>
                <span className="font-bold text-danger">
                  {formatMoneyFa(result.employee.total)} تومان
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <SectionHeading className="text-base font-bold text-(--text-primary)">
              سهم کارفرما
            </SectionHeading>
            <div className="space-y-2 text-sm">
              <p>۲۳٪ از مبلغ مشمول، با احتساب بیمه بیکاری</p>
              <div className="flex flex-wrap gap-2 justify-between">
                <span className="font-bold text-(--text-primary)">جمع سهم کارفرما</span>
                <span className="font-bold text-danger">
                  {formatMoneyFa(result.employer.total)} تومان
                </span>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {result ? (
        <Card className="p-6">
          <p>مبنای محاسبه پس از اعمال سقف: {formatMoneyFa(result.insuranceBase)} تومان</p>
          <p className="text-sm">
            سقف ماه ۳۰ روزه {formatMoneyFa(result.insuranceCeiling)} تومان است. هر سهم به نزدیک‌ترین
            تومان گرد می‌شود.
          </p>
          <div className="flex flex-wrap justify-between items-center gap-3">
            <span className="font-bold text-(--text-primary)">هزینه کل بیمه ماهانه</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xl font-black text-primary">
                {formatMoneyFa(result.totalCost)} تومان
              </span>
              <SaveScenarioButton
                tool="insurance-calculator"
                title={`بیمه حقوق ${formatMoneyFa(result.grossSalary)}`}
                summary={`سهم کارگر: ${formatMoneyFa(result.employee.total)} | سهم کارفرما: ${formatMoneyFa(result.employer.total)} | جمع: ${formatMoneyFa(result.totalCost)}`}
                input={{ grossSalary: gross, benefits: ben }}
                output={result}
                disabled={gross === null}
              />
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
