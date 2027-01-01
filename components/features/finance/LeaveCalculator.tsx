'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';

import { payrollAmount } from '@/features/salary/payroll-input';
import { ordinaryLeave, yearDays } from '@/features/salary/labour-estimates';
export default function LeaveCalculator({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeading = headingLevel === 1 ? 'h2' : 'h3';
  const [salary, setSalary] = useState('');
  const [workDays, setWorkDays] = useState(String(yearDays));
  const [usedDays, setUsedDays] = useState('');

  const sal = payrollAmount(salary);
  const days = payrollAmount(workDays);
  const u = payrollAmount(usedDays, true);
  const result =
    sal !== null && days !== null && days <= yearDays && u !== null && u <= days
      ? ordinaryLeave(sal, days, u)
      : null;
  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <Heading className="text-lg font-bold text-(--text-primary)">محاسبه مرخصی</Heading>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="leave-salary"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              حقوق ماهانه (تومان)
            </label>
            <input
              id="leave-salary"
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
              htmlFor="leave-days"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              روزهای کارکرد در سال ۱۴۰۵
            </label>
            <input
              id="leave-days"
              type="text"
              inputMode="numeric"
              value={workDays}
              onChange={(e) => setWorkDays(e.target.value)}
              placeholder="مثال: ۳۶۵"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
          <div>
            <label
              htmlFor="leave-used"
              className="block text-sm font-semibold text-(--text-secondary) mb-1"
            >
              روزهای استفاده شده
            </label>
            <input
              id="leave-used"
              type="text"
              inputMode="numeric"
              value={usedDays}
              onChange={(e) => setUsedDays(e.target.value)}
              placeholder="مثال: ۱۰"
              className="w-full px-4 py-3 rounded-md border border-(--border-light) bg-(--surface-1) text-(--text-primary)"
            />
          </div>
        </div>
        <p className="text-sm text-(--text-secondary)">
          برای کار عادی با هفته شش‌روزه، سهم سال کامل ۲۶ روز کاری است. کارکرد کمتر از یک سال به نسبت
          روزهای اشتغال محاسبه می‌شود. مانده انتقالی، مشاغل سخت و مرخصی‌های خاص لحاظ نمی‌شوند. ارزش
          تقریبی بر مبنای مزد ماهانه تقسیم بر ۳۰ است و به معنی حق بازخرید قطعی نیست.
        </p>
        {salary !== '' && !result && (
          <p role="alert">
            حقوق مثبت و ۱ تا ۳۶۵ روز کارکرد وارد کنید. روزهای مصرفی باید عدد صحیح بین صفر و روزهای
            کارکرد باشد.
          </p>
        )}
      </Card>

      {result ? (
        <div className="grid gap-4" role="region" aria-label="نتایج محاسبه" aria-live="polite">
          <Card className="p-6 space-y-3">
            <SectionHeading className="text-base font-bold text-(--text-primary)">
              مرخصی استحقاقی
            </SectionHeading>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-(--text-muted)">مرخصی سالانه</span>
                <span className="font-semibold text-(--text-primary)">
                  {result.annualLeave} روز
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-(--text-muted)">استفاده شده</span>
                <span className="font-semibold text-(--text-primary)">{result.usedLeave} روز</span>
              </div>
              <div className="flex justify-between border-t border-(--border-light) pt-2">
                <span className="font-bold text-(--text-primary)">باقیمانده</span>
                <span className="font-bold text-primary">{result.remainingLeave} روز</span>
              </div>
            </div>
          </Card>

          {result.excess > 0 && (
            <p role="status">{result.excess} روز بیش از سهم این دوره ثبت شده است.</p>
          )}
        </div>
      ) : null}

      {result ? (
        <Card className="p-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <span className="font-bold text-(--text-primary)">ارزش تقریبی مرخصی باقیمانده</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xl font-black text-primary">
                {formatMoneyFa(result.leaveValue)} تومان
              </span>
              <SaveScenarioButton
                tool="leave-calculator"
                title={`مرخصی ${result.remainingLeave} روز`}
                summary={`مرخصی باقیمانده: ${result.remainingLeave} روز | ارزش: ${formatMoneyFa(result.leaveValue)}`}
                input={{ salary: sal, days, usedLeave: u }}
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
