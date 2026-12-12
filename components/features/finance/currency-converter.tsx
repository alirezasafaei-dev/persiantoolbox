'use client';

import { useState } from 'react';
import { useMarketData } from '@/shared/hooks/useMarketData';
import Card from '@/shared/ui/Card';
import Button from '@/shared/ui/Button';
import Input from '@/shared/ui/Input';
import { toEnglishDigits } from '@/shared/utils/numbers';

const fallbackCurrencies = [
  { code: 'USD', name: 'دلار آمریکا' },
  { code: 'EUR', name: 'یورو' },
  { code: 'GBP', name: 'پوند انگلستان' },
  { code: 'AED', name: 'درهم امارات' },
  { code: 'TRY', name: 'لیر ترکیه' },
  { code: 'IRR', name: 'ریال ایران' },
];
const formatter = new Intl.NumberFormat('fa-IR', { maximumSignificantDigits: 12 });
const freshnessLabels = {
  live: 'نرخ مرجع تازه دریافت‌شده',
  cached: 'نرخ مرجع ذخیره‌شده',
  stale: 'نرخ مرجع قدیمی',
};
const selectClass =
  'w-full px-4 py-3 bg-(--surface-1) border border-(--border-medium) rounded-md text-(--text-primary)';

function isPositiveFinite(value: number) {
  return Number.isFinite(value) && value > 0;
}

function readPositiveNumber(value: string) {
  const normalized = toEnglishDigits(value.trim()).replace(/[ \u00a0\u202f]/g, ',');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(normalized)) {
    return 0;
  }
  const number = Number(normalized.replaceAll(',', ''));
  return isPositiveFinite(number) ? number : 0;
}

export default function CurrencyConverterPage({ showTitle = true }: { showTitle?: boolean } = {}) {
  const { data, loading, error, refresh } = useMarketData('fx');
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('IRR');
  const [manualMode, setManualMode] = useState(false);
  const [manualRate, setManualRate] = useState('');

  const referenceData = loading || error ? null : data;
  const fromRate = referenceData?.currencies?.[from]?.rate ?? 0;
  const toRate = referenceData?.currencies?.[to]?.rate ?? 0;
  const sameCurrency = from === to;
  const candidateRate = isPositiveFinite(fromRate) ? toRate / fromRate : 0;
  const hasReferenceRate = isPositiveFinite(candidateRate);
  const useManualRate = !sameCurrency && (manualMode || !hasReferenceRate);
  const input = readPositiveNumber(amount);
  const selectedRate = useManualRate ? readPositiveNumber(manualRate) : candidateRate;
  const rate = sameCurrency ? 1 : selectedRate;
  const result = input * rate;
  const receivedAt = referenceData?.timestamp ? new Date(referenceData.timestamp) : null;
  const currencyNames = new Map(
    [...fallbackCurrencies, ...Object.values(data?.currencies ?? {})].map(({ code, name }) => [
      code,
      name,
    ]),
  );
  for (const code of [from, to]) {
    if (!currencyNames.has(code)) {
      currencyNames.set(code, code);
    }
  }
  let quoteStatus = 'نرخ مرجع برای این جفت ارز در دسترس نیست.';
  if (loading) {
    quoteStatus = 'در حال دریافت نرخ مرجع…';
  } else if (error) {
    quoteStatus =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'برای دریافت نرخ به اینترنت وصل شوید.'
        : 'دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.';
  } else if (hasReferenceRate && referenceData) {
    quoteStatus = freshnessLabels[referenceData.freshness];
  }
  const hasResult = isPositiveFinite(result);

  function swapCurrencies() {
    setFrom(to);
    setTo(from);
    setManualRate('');
  }

  return (
    <Card>
      <div className="space-y-6 p-6">
        {showTitle ? <h2 className="text-2xl font-bold text-(--text-primary)">مبدل ارز</h2> : null}
        <p className="text-sm leading-7 text-(--text-muted)">
          نتیجهٔ نرخ مرجع ممکن است با قیمت معامله متفاوت باشد.
        </p>

        <div className="flex flex-wrap items-center gap-3 text-sm text-(--text-muted)">
          <p role="status">{quoteStatus}</p>
          <Button size="sm" variant="secondary" disabled={loading} onClick={refresh}>
            دریافت نرخ مرجع
          </Button>
        </div>
        {hasReferenceRate && receivedAt && Number.isFinite(receivedAt.getTime()) ? (
          <p className="text-sm text-(--text-muted)">
            زمان دریافت نرخ توسط سرویس{' '}
            <time dateTime={receivedAt.toISOString()}>
              {receivedAt.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' })}
            </time>{' '}
            به وقت تهران
          </p>
        ) : null}

        <Input
          label="مبلغ"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={amount.trim() && !input ? 'مبلغ مثبت و معتبر وارد کنید.' : ''}
        />

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
          <label className="min-w-0 space-y-2 text-sm text-(--text-primary)">
            <span className="block">ارز مبدأ</span>
            <select
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setManualRate('');
              }}
              className={selectClass}
            >
              {Array.from(currencyNames, ([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" onClick={swapCurrencies} aria-label="جابجایی ارزها">
            ↔
          </Button>
          <label className="min-w-0 space-y-2 text-sm text-(--text-primary)">
            <span className="block">ارز مقصد</span>
            <select
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setManualRate('');
              }}
              className={selectClass}
            >
              {Array.from(currencyNames, ([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
          </label>
        </div>

        {!sameCurrency && hasReferenceRate ? (
          <label className="flex items-center gap-2 text-sm text-(--text-primary)">
            <input
              type="checkbox"
              checked={manualMode}
              onChange={(event) => {
                setManualMode(event.target.checked);
                if (!event.target.checked) {
                  setManualRate('');
                }
              }}
            />
            استفاده از نرخ دستی
          </label>
        ) : null}
        {useManualRate ? (
          <Input
            label="نرخ تبدیل دستی"
            helperText={`مقدار ${to} به‌ازای یک ${from} را وارد کنید.`}
            inputMode="decimal"
            value={manualRate}
            onChange={(event) => {
              setManualMode(true);
              setManualRate(event.target.value);
            }}
            error={manualRate.trim() && !rate ? 'نرخ مثبت و معتبر وارد کنید.' : ''}
          />
        ) : null}

        {hasResult ? (
          <output
            aria-label="نتیجهٔ تبدیل ارز"
            className="block rounded-lg bg-[rgb(var(--color-info-rgb)/0.1)] p-4 text-center text-(--text-primary)"
          >
            <bdi dir="ltr" className="block break-words text-lg font-semibold">
              {formatter.format(input)} {from} = {formatter.format(result)} {to}
            </bdi>
            {to === 'IRR' ? (
              <span className="block text-sm text-(--text-secondary)">
                معادل {formatter.format(result / 10)} تومان
              </span>
            ) : null}
            {!sameCurrency ? (
              <span className="text-sm text-(--text-muted)">
                {useManualRate ? 'نرخ دستی' : 'نرخ مرجع'}
              </span>
            ) : null}
          </output>
        ) : null}
        {!hasResult && input > 0 && rate > 0 ? (
          <p role="status" className="text-sm text-danger">
            نتیجه خارج از محدودهٔ محاسبه است.
          </p>
        ) : null}
      </div>
    </Card>
  );
}
