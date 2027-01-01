'use client';

import { useState, type ChangeEvent } from 'react';
import { numeric, validYears, validRate, validMoney, repayment } from '@/features/loan/comparison';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';

type Result = {
  rentTotalCost: number;
  buyTotalCost: number;
  buyMonthlyCost: number;
  netSavings: number;
  recommendation: string;
  yearByYear: Array<{
    year: number;
    rentCumulative: number;
    buyCumulative: number;
    equity: number;
  }>;
};

function calculateRentVsBuy(params: {
  homePrice: number;
  downPayment: number;
  loanAmount: number;
  loanRate: number;
  loanYears: number;
  monthlyRent: number;
  rentIncreaseRate: number;
  years: number;
}): Result {
  const {
    homePrice,
    downPayment,
    loanAmount,
    loanRate,
    loanYears,
    monthlyRent,
    rentIncreaseRate,
    years,
  } = params;

  const { payment: monthlyPayment, balance } = repayment(loanAmount, loanRate, loanYears);
  let rentCumulative = 0;
  let buyCumulative = downPayment;
  let currentRent = monthlyRent;

  const yearByYear: Result['yearByYear'] = [];

  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      if (m === 0 && y > 1) {
        currentRent *= 1 + rentIncreaseRate / 100;
      }
      rentCumulative += currentRent;

      if (y <= loanYears) {
        buyCumulative += monthlyPayment;
      }
    }

    const equity = homePrice - balance(12 * y);
    yearByYear.push({
      year: y,
      rentCumulative: Math.round(rentCumulative),
      buyCumulative: Math.round(buyCumulative),
      equity: Math.round(equity),
    });
  }

  const rentTotalCost = Math.round(rentCumulative);
  const buyTotalCost = Math.round(buyCumulative);
  const netSavings = rentTotalCost - buyTotalCost;
  let recommendation = 'جمع پرداخت‌ها برابر است.';
  if (netSavings !== 0) {
    recommendation =
      netSavings > 0 ? 'جمع پرداخت نقدی خرید کمتر است.' : 'جمع پرداخت نقدی اجاره کمتر است.';
  }

  return {
    rentTotalCost,
    buyTotalCost,
    buyMonthlyCost: Math.round(monthlyPayment),
    netSavings: Math.abs(netSavings),
    recommendation,
    yearByYear,
  };
}

export default function RentVsBuyCalculator() {
  const [homePrice, setHomePrice] = useState<string>('5000000000');
  const [downPayment, setDownPayment] = useState<string>('1000000000');
  const [loanRate, setLoanRate] = useState<string>('24');
  const [loanYears, setLoanYears] = useState<string>('20');
  const [monthlyRent, setMonthlyRent] = useState<string>('30000000');
  const [rentIncrease, setRentIncrease] = useState<string>('15');
  const [years, setYears] = useState<string>('10');
  const [result, setResult] = useState<Result | null>(null);

  const [error, setError] = useState('');
  const clear = () => {
    setResult(null);
    setError('');
  };
  const calculate = () => {
    const hp = numeric(homePrice);
    const dp = numeric(downPayment);
    const lr = numeric(loanRate);
    const ly = numeric(loanYears);
    const mr = numeric(monthlyRent);
    const ri = numeric(rentIncrease);
    const y = numeric(years);
    clear();
    if (
      !validMoney(hp) ||
      !hp ||
      !validMoney(dp) ||
      !validMoney(mr) ||
      !validRate(lr) ||
      !validRate(ri) ||
      !validYears(ly) ||
      !validYears(y)
    ) {
      setError(
        'مبلغ‌ها را به تومان کامل، مدت را از ۱ تا ۳۰ سال کامل و نرخ‌ها را به درصد وارد کنید. قیمت ملک باید مثبت و سایر مقادیر نامنفی باشند.',
      );
      return;
    }
    if (dp > hp) {
      setError('پیش‌پرداخت نمی‌تواند بیشتر از قیمت ملک باشد.');
      return;
    }
    const next = calculateRentVsBuy({
      homePrice: hp,
      downPayment: dp,
      loanAmount: hp - dp,
      loanRate: lr,
      loanYears: ly,
      monthlyRent: mr,
      rentIncreaseRate: ri,
      years: y,
    });
    if (!validMoney(next.rentTotalCost) || !validMoney(next.buyTotalCost)) {
      setError('مقادیر برای محاسبهٔ دقیق بیش از حد بزرگ‌اند.');
      return;
    }
    setResult(next);
  };

  return (
    <div className="space-y-6" onChangeCapture={clear}>
      <Card className="p-6 space-y-4">
        <h1 className="text-2xl font-bold text-(--text-primary)">مقایسه اجاره و خرید مسکن</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              label: 'قیمت ملک (تومان)',
              value: homePrice,
              set: setHomePrice,
              inputId: 'home-price',
            },
            {
              label: 'پیش‌پرداخت (تومان)',
              value: downPayment,
              set: setDownPayment,
              inputId: 'down-payment',
            },
            {
              label: 'نرخ سود وام سالانه (%)',
              value: loanRate,
              set: setLoanRate,
              inputId: 'loan-rate',
            },
            { label: 'مدت وام (سال)', value: loanYears, set: setLoanYears, inputId: 'loan-years' },
            {
              label: 'اجاره ماهانه فعلی (تومان)',
              value: monthlyRent,
              set: setMonthlyRent,
              inputId: 'monthly-rent',
            },
            {
              label: 'نرخ افزایش اجاره سالانه (%)',
              value: rentIncrease,
              set: setRentIncrease,
              inputId: 'rent-increase',
            },
          ].map((item) => (
            <div key={item.label}>
              <label
                htmlFor={item.inputId}
                className="block text-sm font-medium text-(--text-primary) mb-1"
              >
                {item.label}
              </label>
              <input
                id={item.inputId}
                type="number"
                value={item.value}
                onChange={(e: ChangeEvent<HTMLInputElement>) => item.set(e.target.value)}
                className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
              />
            </div>
          ))}
          <div>
            <label
              htmlFor="compare-years"
              className="block text-sm font-medium text-(--text-primary) mb-1"
            >
              مدت مقایسه (سال)
            </label>
            <input
              id="compare-years"
              type="number"
              value={years}
              min="1"
              max="30"
              onChange={(e: ChangeEvent<HTMLInputElement>) => setYears(e.target.value)}
              className="w-full px-3 py-2 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary) text-sm"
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
              قیمت ملک ثابت فرض شده است. پرداخت خرید شامل پیش‌پرداخت و اقساط تا پایان مقایسه است.
              تفاوت پرداخت نقدی با سود اقتصادی فرق دارد. تغییر قیمت، تعمیرات، هزینهٔ معامله و بازده
              سرمایهٔ جایگزین لحاظ نشده‌اند.
            </p>
            <div className="text-center mb-4">
              <p className="text-lg font-bold text-(--text-primary)">{result.recommendation}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-info-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">هزینه اجاره کل</p>
                <p className="text-lg font-bold text-info">{formatMoneyFa(result.rentTotalCost)}</p>
              </div>
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-success-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">هزینه خرید کل</p>
                <p className="text-lg font-bold text-success">
                  {formatMoneyFa(result.buyTotalCost)}
                </p>
                <p className="text-xs text-(--text-muted)">
                  قسط ماهانه: {formatMoneyFa(result.buyMonthlyCost)}
                </p>
              </div>
              <div className="p-4 rounded-lg text-center bg-[rgb(var(--color-primary-rgb)/0.1)]">
                <p className="text-xs text-(--text-muted)">اختلاف پرداخت‌ها</p>
                <p className="text-lg font-bold text-primary">
                  {formatMoneyFa(result.netSavings)} تومان
                </p>
              </div>
            </div>
          </Card>

          {result.yearByYear.length > 0 && (
            <Card className="p-6">
              <h2 className="font-bold text-(--text-primary) mb-3">مقایسه سالانه</h2>
              <div className="space-y-2">
                {result.yearByYear.map((item) => (
                  <div key={item.year} className="grid grid-cols-4 gap-2 text-sm">
                    <span className="text-(--text-muted)">سال {item.year}</span>
                    <span className="text-info font-mono">
                      اجاره: {formatMoneyFa(item.rentCumulative)}
                    </span>
                    <span className="text-success font-mono">
                      خرید: {formatMoneyFa(item.buyCumulative)}
                    </span>
                    <span className="text-info font-mono">
                      ارزش ملک پس از کسر بدهی: {formatMoneyFa(item.equity)}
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
