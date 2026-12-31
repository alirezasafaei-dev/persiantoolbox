'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';

import { estimatePayrollInsurance } from '@/features/salary/payroll-deductions';
import { payrollAmount } from '@/features/salary/payroll-input';

import { annualAward, servicePay } from '@/features/salary/labour-estimates';

type HiringResult = {
  baseSalary: number;
  insuranceEmployer: number;
  bonus: number;
  accrued: number;
  severance: number;
  foodAllowance: number;
  housingAllowance: number;
  totalMonthly: number;
  totalAnnual: number;
};

function calculateHiring(
  baseSalary: number,
  foodAllowance: number,
  housingAllowance: number,
  yearsOfService: number,
): HiringResult | null {
  if (baseSalary <= 0) {
    return null;
  }

  const insuranceEmployer = estimatePayrollInsurance(baseSalary + foodAllowance + housingAllowance)
    .employer.total;
  const award = annualAward(baseSalary).annualBonus;
  const annualService = servicePay(baseSalary, 1);
  const totalAnnual =
    (baseSalary + insuranceEmployer + foodAllowance + housingAllowance) * 12 +
    award +
    annualService;
  const totalMonthly = totalAnnual / 12;
  return {
    accrued: servicePay(baseSalary, yearsOfService),
    baseSalary,
    insuranceEmployer,
    bonus: award / 12,
    severance: annualService / 12,
    foodAllowance,
    housingAllowance,
    totalMonthly,
    totalAnnual,
  };
}

export default function HiringCostCalculator() {
  const [baseSalary, setBaseSalary] = useState('');
  const [foodAllowance, setFoodAllowance] = useState('');
  const [housingAllowance, setHousingAllowance] = useState('');
  const [yearsOfService, setYearsOfService] = useState('1');

  const baseNum = payrollAmount(baseSalary);
  const foodNum = payrollAmount(foodAllowance, true);
  const housingNum = payrollAmount(housingAllowance, true);
  const yearsNum = payrollAmount(yearsOfService, true);
  const result =
    baseNum !== null &&
    foodNum !== null &&
    housingNum !== null &&
    yearsOfService !== '' &&
    yearsNum !== null &&
    yearsNum <= 35
      ? calculateHiring(baseNum, foodNum, housingNum, yearsNum)
      : null;

  const ResultRow = ({
    label,
    value,
    highlight = false,
  }: {
    label: string;
    value: string;
    highlight?: boolean;
  }) => (
    <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
      <span className="text-sm text-(--text-muted)">{label}</span>
      <span
        className={`text-sm font-bold ${highlight ? 'text-success text-lg' : 'text-(--text-primary)'}`}
      >
        {value} تومان
      </span>
    </div>
  );

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            محاسبه هزینه واقعی استخدام
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            محاسبه هزینه کل استخدام کارگر شامل بیمه، عیدانه، سنوات و مزایای قانونی بر اساس قانون کار
            ۱۴۰۵
          </p>
          <div className="flex flex-wrap gap-3 text-sm text-(--text-muted)">
            <span className="rounded-full border border-(--border-light) px-3 py-1">
              بیمه کارفرما ۲۳٪
            </span>
            <span className="rounded-full border border-(--border-light) px-3 py-1">
              عیدانه و سنوات
            </span>
            <span className="rounded-full border border-(--border-light) px-3 py-1">
              قانون کار ۱۴۰۵
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">اطلاعات استخدام</h2>
          <div className="space-y-3">
            <div>
              <label htmlFor="hc-salary" className="text-sm text-(--text-muted)">
                حقوق پایه ماهانه (تومان)
              </label>
              <input
                id="hc-salary"
                type="text"
                inputMode="numeric"
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                placeholder="مثال: ۲۰٬۰۰۰٬۰۰۰"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="حقوق پایه"
              />
            </div>
            <div>
              <label htmlFor="hc-food" className="text-sm text-(--text-muted)">
                حق غذا (تومان)
              </label>
              <input
                id="hc-food"
                type="text"
                inputMode="numeric"
                value={foodAllowance}
                onChange={(e) => setFoodAllowance(e.target.value)}
                placeholder="اختیاری"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="حق غذا"
              />
            </div>
            <div>
              <label htmlFor="hc-housing" className="text-sm text-(--text-muted)">
                حق مسکن (تومان)
              </label>
              <input
                id="hc-housing"
                type="text"
                inputMode="numeric"
                value={housingAllowance}
                onChange={(e) => setHousingAllowance(e.target.value)}
                placeholder="اختیاری"
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="حق مسکن"
              />
            </div>
            <div>
              <label htmlFor="hc-years" className="text-sm text-(--text-muted)">
                سابقه خدمت (سال)
              </label>
              <input
                id="hc-years"
                type="text"
                inputMode="numeric"
                value={yearsOfService}
                onChange={(e) => setYearsOfService(e.target.value)}
                className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) focus:border-primary focus:outline-hidden"
                aria-label="سابقه خدمت"
              />
            </div>
          </div>
          <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
            فقط مزایای نقدی مشمول بیمه را وارد کنید. حق بیمه کارفرما با احتساب بیمه بیکاری، ۲۳٪ از
            مجموع حقوق و این مزایا تا سقف ماه ۳۰ روزه در سال ۱۴۰۵ است.
          </div>
          {!result && (baseSalary !== '' || foodNum === null || housingNum === null) && (
            <p role="alert">
              حقوق باید عدد صحیح مثبت، مزایا نامنفی و سابقه عدد صحیح بین صفر و ۳۵ باشد.
            </p>
          )}
        </Card>

        {result ? (
          <Card
            className="p-6 space-y-3"
            role="region"
            aria-live="polite"
            aria-label="نتیجه محاسبه هزینه استخدام"
          >
            <h2 className="text-lg font-semibold text-(--text-primary)">جزئیات هزینه ماهانه</h2>
            <ResultRow label="حقوق پایه" value={formatMoneyFa(result.baseSalary)} />
            <ResultRow label="بیمه کارفرما (۲۳٪)" value={formatMoneyFa(result.insuranceEmployer)} />
            <ResultRow label="ذخیره ماهانه عیدی" value={formatMoneyFa(result.bonus)} />
            <ResultRow label="ذخیره ماهانه سنوات" value={formatMoneyFa(result.severance)} />
            <ResultRow label="سنوات کل سابقه (خارج از جمع)" value={formatMoneyFa(result.accrued)} />
            <p className="text-sm">
              برآورد یک سال کامل با مزد ثابت و بدون تسویه قبلی است. هزینه سالانه با مبالغ گردنشده
              ذخایر محاسبه می‌شود. سابقه فقط برای نمایش سنوات انباشته است.
            </p>
            {result.foodAllowance > 0 && (
              <ResultRow label="حق غذا" value={formatMoneyFa(result.foodAllowance)} />
            )}
            {result.housingAllowance > 0 && (
              <ResultRow label="حق مسکن" value={formatMoneyFa(result.housingAllowance)} />
            )}
            <div className="pt-2">
              <ResultRow
                label="هزینه کل ماهانه"
                value={formatMoneyFa(result.totalMonthly)}
                highlight
              />
            </div>
            <div className="pt-2">
              <div className="flex items-center justify-between py-2 border-b border-(--border-light)">
                <span className="text-sm font-semibold text-(--text-primary)">هزینه کل سالانه</span>
                <span className="text-lg font-bold text-success">
                  {formatMoneyFa(result.totalAnnual)} تومان
                </span>
              </div>
            </div>
            <div className="rounded-md bg-(--bg-subtle) p-3 text-xs text-(--text-muted)">
              ⚠️ این محاسبات صرفاً جهت اطلاع‌رسانی است و جایگزین قوانین رسمی کار نیست.
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
