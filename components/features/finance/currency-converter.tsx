'use client';

import { useState, useCallback, useMemo, type ChangeEvent } from 'react';
import Card from '@/shared/ui/Card';
import Button from '@/shared/ui/Button';
import Input from '@/shared/ui/Input';
import { useMarketData } from '@/shared/hooks/useMarketData';

const FALLBACK_CURRENCIES = [
  { code: 'USD', name: 'دلار آمریکا' },
  { code: 'EUR', name: 'یورو' },
  { code: 'GBP', name: 'پوند انگلیس' },
  { code: 'AED', name: 'درهم امارات' },
  { code: 'TRY', name: 'لیر ترکیه' },
  { code: 'IRR', name: 'ریال ایران' },
];

function getFreshnessClass(freshness: string) {
  switch (freshness) {
    case 'live':
      return 'bg-success';
    case 'cached':
      return 'bg-warning';
    default:
      return 'bg-danger';
  }
}

function getFreshnessLabel(freshness: string) {
  switch (freshness) {
    case 'live':
      return 'زنده';
    case 'cached':
      return 'کش شده';
    default:
      return 'قدیمی';
  }
}

export default function CurrencyConverterPage({ showTitle = true }: { showTitle?: boolean } = {}) {
  const { data: marketData, error: marketError, loading, refresh } = useMarketData();
  const [amount, setAmount] = useState<string>('1');
  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState('IRR');
  const [result, setResult] = useState<number | null>(null);

  const currencies = useMemo(
    () => (marketData ? Object.values(marketData.currencies) : FALLBACK_CURRENCIES),
    [marketData],
  );

  const convert = useCallback(() => {
    const numAmount = Number(amount);
    const fromRate = marketData?.currencies[fromCurrency]?.rate;
    const toRate = marketData?.currencies[toCurrency]?.rate;
    if (!Number.isFinite(numAmount) || numAmount <= 0 || !fromRate || !toRate) {
      setResult(null);
      return;
    }
    const converted = (numAmount / fromRate) * toRate;
    setResult(toCurrency === 'IRR' ? converted / 10 : converted);
  }, [amount, fromCurrency, toCurrency, marketData]);
  const swapCurrencies = useCallback(() => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
    setResult(null);
  }, [fromCurrency, toCurrency]);

  return (
    <div className="space-y-6">
      <Card>
        <div className="p-6 space-y-6">
          {showTitle || marketData ? (
            <div className="flex items-center justify-between">
              {showTitle ? (
                <h2 className="text-2xl font-bold text-(--text-primary)">مبدل ارز</h2>
              ) : null}
              {marketData ? (
                <div className="flex items-center gap-2 text-xs text-(--text-muted)">
                  <span
                    className={`w-2 h-2 rounded-full ${getFreshnessClass(marketData.freshness)}`}
                  />
                  <span>{getFreshnessLabel(marketData.freshness)}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm text-(--text-muted)">دریافت نرخ مرجع نیازمند اینترنت است.</p>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null);
                void refresh();
              }}
              disabled={loading}
            >
              {loading ? 'در حال دریافت…' : 'دریافت نرخ مرجع'}
            </Button>
          </div>

          {marketError ? (
            <div className="p-3 rounded-lg text-sm bg-[rgb(var(--color-danger-rgb)/0.1)] text-danger">
              {marketError}
            </div>
          ) : null}

          <Input
            label="مبلغ"
            type="number"
            min="0"
            value={amount}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              setAmount(e.target.value);
              setResult(null);
            }}
            placeholder="مبلغ را وارد کنید"
          />

          <div className="grid grid-cols-[1fr_auto_1fr] gap-4 items-end">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-(--text-primary)">از</label>
              <select
                value={fromCurrency}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => {
                  setFromCurrency(e.target.value);
                  setResult(null);
                }}
                aria-label="ارز مبدأ"
                className="w-full px-4 py-3 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary)"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <Button variant="secondary" onClick={swapCurrencies} aria-label="جابجایی ارزها">
              ↔
            </Button>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-(--text-primary)">به</label>
              <select
                value={toCurrency}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => {
                  setToCurrency(e.target.value);
                  setResult(null);
                }}
                aria-label="ارز مقصد"
                className="w-full px-4 py-3 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary)"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Button onClick={convert} disabled={!marketData || loading} fullWidth>
            تبدیل کن
          </Button>

          {result !== null && (
            <div className="p-4 rounded-lg bg-[rgb(var(--color-info-rgb)/0.1)]">
              <p className="text-lg font-semibold text-center text-(--text-primary)">
                {parseFloat(amount).toLocaleString('fa-IR')} {fromCurrency} ={' '}
                {result.toLocaleString('fa-IR')} {toCurrency === 'IRR' ? 'تومان' : toCurrency}
              </p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
