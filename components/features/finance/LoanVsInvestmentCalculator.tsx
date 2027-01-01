'use client';

import { useState, type ChangeEvent } from 'react';
import { numeric, validYears, validRate, validMoney, repayment } from '@/features/loan/comparison';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';

type Result = {
  loanTotalCost: number;
  investmentReturn: number;
  netBenefit: number;
  recommendation: string;
  monthlyBreakdown: Array<{
    month: number;
    loanBalance: number;
    investmentValue: number;
  }>;
};

function calculateLoanVsInvestment(params: {
  loanAmount: number;
  loanRate: number;
  loanYears: number;
  investmentReturn: number;
  investmentYears: number;
}): Result {
  const { loanAmount, loanRate, loanYears, investmentReturn, investmentYears } = params;

  const { balance, cost: loanTotalCost } = repayment(loanAmount, loanRate, loanYears);
  const monthlyInvestRate = investmentReturn / 1200;
  const totalLoanMonths = loanYears * 12;
  const totalInvestMonths = investmentYears * 12;
  let investmentValue = loanAmount;
  const monthlyBreakdown: Result['monthlyBreakdown'] = [];
  const maxMonths = Math.max(totalLoanMonths, totalInvestMonths);

  for (let m = 1; m <= maxMonths; m++) {
    if (m <= totalInvestMonths) {
      investmentValue = investmentValue * (1 + monthlyInvestRate);
    }
    const loanBalance = balance(m);

    if (m % 12 === 0) {
      monthlyBreakdown.push({
        month: m,
        loanBalance: Math.max(0, loanBalance),
        investmentValue: Math.round(investmentValue),
      });
    }
  }

  const investmentReturnAmount = Math.round(investmentValue - loanAmount);
  const netBenefit = investmentReturnAmount - loanTotalCost;
  let recommendation = 'در این محاسبه بازده و هزینه سربه‌سر است.';
  if (netBenefit !== 0) {
    recommendation =
      netBenefit > 0 ? 'بازده فرضی از هزینه وام بیشتر است.' : 'بازده فرضی از هزینه وام کمتر است.';
  }

  return {
    loanTotalCost: Math.round(loanTotalCost),
    investmentReturn: investmentReturnAmount,
    netBenefit,
    recommendation,
    monthlyBreakdown,
  };
}

export default function LoanVsInvestmentCalculator() {
  const [loanAmount, setLoanAmount] = useState<string>('1000000000');
  const [loanRate, setLoanRate] = useState<string>('24');
  const [loanYears, setLoanYears] = useState<string>('5');
  const [investReturn, setInvestReturn] = useState<string>('30');
  const [investYears, setInvestYears] = useState<string>('5');
  const [result, setResult] = useState<Result | null>(null);

  const [error, setError] = useState('');
  const clear = () => {
    setResult(null);
    setError('');
  };
  const calculate = () => {
    const la = numeric(loanAmount);
    const lr = numeric(loanRate);
    const ly = numeric(loanYears);
    const ir = numeric(investReturn);
    const iy = numeric(investYears);
    clear();
    if (
      !validMoney(la) ||
      !la ||
      !validRate(lr) ||
      !validYears(ly) ||
      !Number.isFinite(ir) ||
      ir < -100 ||
      !validYears(iy)
    ) {
      setError(
        'مبلغ‌ها را به تومان کامل، مدت را از ۱ تا ۳۰ سال کامل و نرخ‌ها را به درصد وارد کنید. وام باید مثبت، سود وام نامنفی و بازده دست‌کم منفی ۱۰۰ درصد باشد.',
      );
      return;
    }

    const next = calculateLoanVsInvestment({
      loanAmount: la,
      loanRate: lr,
      loanYears: ly,
      investmentReturn: ir,
      investmentYears: iy,
    });
    if (
      !Number.isSafeInteger(next.netBenefit) ||
      !Number.isSafeInteger(next.investmentReturn) ||
      !validMoney(next.loanTotalCost) ||
      next.monthlyBreakdown.some(
        (row) => !validMoney(row.investmentValue) || !Number.isFinite(row.loanBalance),
      )
    ) {
      setError('مقادیر برای محاسبهٔ دقیق بیش از حد بزرگ‌اند.');
      return;
    }
    setResult(next);
  };

  return (
    <div className="space-y-6" onChangeCapture={clear}>
      <Card className="p-6 space-y-4">
        <h1 className="text-2xl font-bold text-(--text-primary)">مقایسه وام با سرمایه‌گذاری</h1>
        <p className="text-sm text-(--text-muted)">بازده فرضی را با هزینهٔ وام مقایسه کنید.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="loan-amount"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              مبلغ وام (تومان)
            </label>
            <input
              id="loan-amount"
              type="number"
              value={loanAmount}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setLoanAmount(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              aria-label="مبلغ وام"
            />
          </div>
          <div>
            <label
              htmlFor="loan-rate"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              نرخ سود وام سالانه (%)
            </label>
            <input
              id="loan-rate"
              type="number"
              value={loanRate}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setLoanRate(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              aria-label="نرخ سود وام سالانه"
            />
          </div>
          <div>
            <label
              htmlFor="loan-years"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              مدت وام (سال)
            </label>
            <input
              id="loan-years"
              type="number"
              value={loanYears}
              min="1"
              max="30"
              onChange={(e: ChangeEvent<HTMLInputElement>) => setLoanYears(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              aria-label="مدت وام"
            />
          </div>
          <div>
            <label
              htmlFor="invest-return"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              بازده سرمایه‌گذاری سالانه (%)
            </label>
            <input
              id="invest-return"
              type="number"
              value={investReturn}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setInvestReturn(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              aria-label="بازده سرمایه‌گذاری سالانه"
            />
          </div>
          <div>
            <label
              htmlFor="invest-years"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              مدت سرمایه‌گذاری (سال)
            </label>
            <input
              id="invest-years"
              type="number"
              value={investYears}
              min="1"
              max="30"
              onChange={(e: ChangeEvent<HTMLInputElement>) => setInvestYears(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              aria-label="مدت سرمایه‌گذاری"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={calculate}
          className="w-full py-3 px-6 bg-primary text-(--text-inverted) rounded-lg font-semibold hover:opacity-90 transition"
        >
          مقایسه کن
        </button>
      </Card>

      {Boolean(error) && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {result ? (
        <>
          <Card className="p-6" role="region" aria-label="نتایج محاسبه" aria-live="polite">
            <p className="mb-3 text-sm">
              نرخ‌ها اسمی سالانه با محاسبهٔ ماهانه‌اند. بازده به‌صورت مرکب تا پایان دورهٔ
              سرمایه‌گذاری محاسبه می‌شود. اقساط از منابع دیگر پرداخت می‌شوند. این اختلاف ساده، ریسک،
              کارمزد و ارزش زمانی پول را لحاظ نمی‌کند و بازده تضمین‌شده نیست.
            </p>
            <div className="text-center mb-4">
              <p className="text-lg font-bold text-(--text-primary)">{result.recommendation}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-danger-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">هزینه خالص وام</p>
                <p className="text-lg font-bold text-danger">
                  {formatMoneyFa(result.loanTotalCost)} تومان
                </p>
              </div>
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-success-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">بازده سرمایه‌گذاری</p>
                <p className="text-lg font-bold text-success">
                  {formatMoneyFa(result.investmentReturn)} تومان
                </p>
              </div>
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-primary-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">بازده منهای هزینهٔ وام</p>
                <p className="text-lg font-bold text-primary">
                  {formatMoneyFa(result.netBenefit)} تومان
                </p>
              </div>
            </div>
          </Card>

          {result.monthlyBreakdown.length > 0 && (
            <Card className="p-6">
              <h2 className="font-bold text-(--text-primary) mb-3">رشد سالانه</h2>
              <div className="space-y-2">
                {result.monthlyBreakdown.map((item) => (
                  <div key={item.month} className="grid grid-cols-3 gap-2 text-sm">
                    <span className="text-(--text-muted)">سال {item.month / 12}</span>
                    <span className="text-danger font-mono">
                      مانده وام: {formatMoneyFa(item.loanBalance)}
                    </span>
                    <span className="text-success font-mono">
                      ارزش سرمایه: {formatMoneyFa(item.investmentValue)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
