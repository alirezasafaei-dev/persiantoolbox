'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useMarketData } from '@/shared/hooks/useMarketData';
import Card from '@/shared/ui/Card';
import LoadingSpinner from '@/shared/ui/LoadingSpinner';
import InvestmentSimulator, { type InvestmentInputs } from './InvestmentSimulator';
import AssetComparison from './AssetComparison';
import DollarConversion from './DollarConversion';
import PresetScenarios from './PresetScenarios';

const referenceRateFormatter = new Intl.NumberFormat('fa-IR', {
  maximumSignificantDigits: 8,
});

function formatNumber(num: number): string {
  return new Intl.NumberFormat('fa-IR').format(Math.round(num));
}

function formatChange(change: number): string {
  const sign = change >= 0 ? '+' : '';
  return `${sign}${change.toFixed(2)}%`;
}

function MarketQuotes() {
  const { data, loading, error, refresh } = useMarketData();

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <div className="p-6 text-center">
            <p role="status" className="text-sm text-(--text-muted)">
              {error}
            </p>
            <button type="button" onClick={refresh} className="mt-4 text-primary hover:underline">
              تلاش مجدد
            </button>
          </div>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-(--text-muted)">دریافت نرخ‌های مرجع نیازمند اینترنت است.</p>
        <button type="button" onClick={refresh} className="text-primary underline">
          دریافت نرخ‌های مرجع
        </button>
      </div>
    );
  }

  let freshnessDotClass = 'bg-red-500';
  let freshnessLabel = 'دادهٔ قدیمی';
  if (data.freshness === 'live') {
    freshnessDotClass = 'bg-green-500';
    freshnessLabel = 'دادهٔ تازه دریافت‌شده';
  } else if (data.freshness === 'cached') {
    freshnessDotClass = 'bg-yellow-500';
    freshnessLabel = 'دادهٔ ذخیره‌شده';
  }

  return (
    <>
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-2 text-sm text-(--text-muted)">
          <span className={`w-2 h-2 rounded-full ${freshnessDotClass}`} />
          <span>{freshnessLabel}</span>
          <button type="button" onClick={refresh} className="text-primary hover:underline">
            بروزرسانی
          </button>
        </div>
      </div>

      {/* Currency Rates */}
      <section>
        <h2 className="text-xl font-bold text-(--text-primary) mb-4">نرخ مرجع ارز</h2>
        <p className="mb-4 text-sm text-(--text-muted)">
          نرخ‌های مرجع ارز به‌ازای یک دلار آمریکا از ExchangeRate-API دریافت می‌شوند و برای مقایسهٔ
          مرجع‌اند؛ نرخ خرید و فروش بازار ایران جداست.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Object.values(data.currencies).map((currency) => (
            <Card key={currency.code} className="p-4">
              <div className="text-center">
                <div className="text-sm text-(--text-muted)">{currency.name}</div>
                <div className="text-lg font-bold text-(--text-primary)">
                  {referenceRateFormatter.format(currency.rate)}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Gold Price */}
      <section>
        <h2 className="text-xl font-bold text-(--text-primary) mb-4">
          برآورد جهانی طلای خالص بر مبنای تتر گلد
        </h2>
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-(--text-muted)">
                هر گرم طلای خالص، بر اساس XAU₮ از CoinGecko و نرخ مرجع ریال. قیمت معامله در ایران
                نیست.
              </div>
              <div className="text-2xl font-bold text-(--text-primary)">
                {formatNumber(data.gold.pricePerGram)} ریال
              </div>
              <div className="text-sm text-(--text-muted)">
                {new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(
                  data.gold.pricePerGram / 10,
                )}{' '}
                تومان
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Crypto Prices */}
      <section>
        <h2 className="text-xl font-bold text-(--text-primary) mb-4">ارزهای دیجیتال</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.values(data.crypto).map((crypto) => (
            <Card key={crypto.symbol} className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-(--text-muted)">{crypto.name}</div>
                  <div className="text-2xl font-bold text-(--text-primary)">
                    ${formatNumber(crypto.priceUSD)}
                  </div>
                </div>
                <div
                  className={`text-lg font-bold ${crypto.change24h >= 0 ? 'text-green-500' : 'text-red-500'}`}
                >
                  {formatChange(crypto.change24h)}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Data Sources */}
      <section className="text-sm text-(--text-muted)">
        <p>منابع داده: {data.sources.join(', ')}</p>
        <p>زمان دریافت داده: {new Date(data.timestamp).toLocaleString('fa-IR')}</p>
      </section>
    </>
  );
}

export default function MarketDashboard() {
  const simulatorRef = useRef<HTMLElement>(null);
  const [applied, setApplied] = useState<{ inputs: InvestmentInputs; revision: number }>();

  function applyScenario(inputs: InvestmentInputs) {
    setApplied((previous) => ({ inputs, revision: (previous?.revision ?? 0) + 1 }));
    simulatorRef.current?.focus();
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-(--text-primary)">داشبورد بازار</h1>
      <section
        aria-label="قیمت‌های بازار ایران"
        className="space-y-1 text-sm text-(--text-secondary)"
      >
        <p>طلای ۱۸ عیار و سکه در بازار ایران: در دسترس نیست</p>
        <p>نرخ بازار آزاد ارز در ایران: در دسترس نیست</p>
      </section>
      <Link href="/market/currency-rates" className="inline-block text-sm text-primary underline">
        راهنمای نرخ مرجع ارز
      </Link>
      <MarketQuotes />
      <DollarConversion />

      {/* Investment Simulator */}
      <section
        ref={simulatorRef}
        tabIndex={-1}
        aria-label="شبیه‌ساز سرمایه‌گذاری"
        className="scroll-mt-24"
      >
        <InvestmentSimulator key={applied?.revision} initial={applied?.inputs} />
      </section>

      {/* Asset Comparison */}
      <section>
        <AssetComparison />
      </section>

      {/* Preset Scenarios */}
      <section>
        <PresetScenarios onApply={applyScenario} />
      </section>
    </div>
  );
}
