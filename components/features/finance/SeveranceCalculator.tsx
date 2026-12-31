'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';

import { payrollAmount } from '@/features/salary/payroll-input';
import { servicePay, unusedLeavePay, payrollBasis } from '@/features/salary/labour-estimates';
export default function SeveranceCalculator({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeading = headingLevel === 1 ? 'h2' : 'h3';
  const [salary, setSalary] = useState('');
  const [years, setYears] = useState('');
  const [months, setMonths] = useState('');
  const [leaveDays, setLeaveDays] = useState('');

  const sal = payrollAmount(salary);
  const y = payrollAmount(years, true);
  const m = payrollAmount(months, true);
  const ld = payrollAmount(leaveDays, true);
  const valid =
    sal !== null &&
    y !== null &&
    y <= 35 &&
    m !== null &&
    m <= 11 &&
    y + m > 0 &&
    ld !== null &&
    ld <= 365;
  const severancePay = valid ? servicePay(sal, y, m) : 0;
  const leavePay = valid ? unusedLeavePay(sal, ld) : 0;
  const result = valid
    ? {
        basis: payrollBasis,
        yearsOfService: y,
        monthsWorked: m,
        severancePay,
        leavePay,
        total: severancePay + leavePay,
      }
    : null;
  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <Heading className="text-lg font-bold text-(--text-primary)">
          محاسبه حق سنوات و مرخصی
        </Heading>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="sev-salary"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              آخرین حقوق ماهانه (تومان)
            </label>
            <input
              id="sev-salary"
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
              htmlFor="sev-years"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              سابقه خدمت (سال)
            </label>
            <input
              id="sev-years"
              type="text"
              inputMode="numeric"
              value={years}
              onChange={(e) => setYears(e.target.value)}
              placeholder="مثال: ۵"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="sev-months"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              ماه‌های اضافی
            </label>
            <input
              id="sev-months"
              type="text"
              inputMode="numeric"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
              placeholder="مثال: ۳"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="sev-leave"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              روزهای مرخصی استفاده نشده
            </label>
            <input
              id="sev-leave"
              type="text"
              inputMode="numeric"
              value={leaveDays}
              onChange={(e) => setLeaveDays(e.target.value)}
              placeholder="مثال: ۱۵"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
        </div>
        <p className="text-sm text-(--text-secondary)">
          برآورد پایان قرارداد موقت برای سابقه تسویه‌نشده است. طبق ماده ۲۴ و تبصره ۴ ماده ۷ قانون
          کار، برای هر سال یک ماه آخرین مزد و برای ماه‌های اضافه به همان نسبت منظور می‌شود. فقط
          مانده مرخصی قابل پرداخت را وارد کنید. ارزش هر روز به‌طور تقریبی یک سی‌ام مزد ماهانه است.
        </p>
        {salary !== '' && !result && (
          <p role="alert">
            مزد مثبت، سابقه تا ۳۵ سال، ماه اضافه از صفر تا ۱۱ و مرخصی از صفر تا ۳۶۵ روز را با عدد
            صحیح وارد کنید. حداقل یک ماه سابقه لازم است.
          </p>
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
              حق سنوات
            </SectionHeading>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-(--text-muted)">سابقه کل</span>
                <span className="font-semibold text-(--text-primary)">
                  {result.yearsOfService} سال و {result.monthsWorked} ماه
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-(--text-muted)">حق سنوات</span>
                <span className="font-bold text-primary">
                  {formatMoneyFa(result.severancePay)} تومان
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <SectionHeading className="text-base font-bold text-(--text-primary)">
              مرخصی استفاده نشده
            </SectionHeading>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-(--text-muted)">روزهای باقیمانده</span>
                <span className="font-semibold text-(--text-primary)">{ld} روز</span>
              </div>
              <div className="flex justify-between">
                <span className="text-(--text-muted)">حق مرخصی</span>
                <span className="font-bold text-primary">
                  {formatMoneyFa(result.leavePay)} تومان
                </span>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {result ? (
        <Card className="p-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <span className="font-bold text-(--text-primary)">جمع برآوردی</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xl font-black text-primary">
                {formatMoneyFa(result.total)} تومان
              </span>
              <SaveScenarioButton
                tool="severance-calculator"
                title={`سنوات ${y} سال`}
                summary={`سنوات: ${formatMoneyFa(result.severancePay)} | مرخصی: ${formatMoneyFa(result.leavePay)} | جمع: ${formatMoneyFa(result.total)}`}
                input={{ salary: sal, years: y, months: m, leaveDays: ld }}
                output={result}
                disabled={sal === null}
              />
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
