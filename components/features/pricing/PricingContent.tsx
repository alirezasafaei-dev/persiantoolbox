'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import {
  isAnnualPlan,
  purchasePath,
  purchasePlans,
  type BillingPeriod,
} from '@/lib/pricing/purchase';
import CheckoutNotice from './CheckoutNotice';
import CreditBalancePanel from '../monetization/CreditBalancePanel';
import { formatPrice } from '@/lib/pricing/exportCredits';
import { getYearlyMonthlyEquivalent, type PublicPricingConfig } from '@/lib/pricing/pricingConfig';
import { usePricingConfig } from '@/shared/hooks/usePricingConfig';
import type { CreditPlanId } from '@/lib/pricing/exportCredits';

type TrialStatus = {
  status: 'available' | 'consumed' | 'expired' | 'logged-out' | 'unavailable' | 'pending' | 'error';
  remainingDays: number;
  logged: boolean;
};

type PricingContentProps = {
  initialPricing?: PublicPricingConfig;
};

function buildSubscriptionPlans(pricing: PublicPricingConfig, period: BillingPeriod) {
  return purchasePlans(pricing, period)
    .filter((plan) => isAnnualPlan(plan.id))
    .map((plan) => ({
      ...plan,
      priceLabel: formatPrice(plan.price) + (period === 'yearly' ? ' تومان / سالانه' : ' تومان'),
      monthlyLabel: `${formatPrice(
        period === 'yearly' ? getYearlyMonthlyEquivalent(plan.price) : plan.price,
      )} تومان / ماه`,
      recommended: plan.recommended ?? plan.id === 'standard',
    }));
}

export default function PricingContent({ initialPricing }: PricingContentProps) {
  const {
    pricing,
    loading: pricingLoading,
    error: pricingError,
  } = usePricingConfig(initialPricing);
  const { billingActive, annualActive, loading, notice, blocked, handleCheckout } =
    usePlanCheckout();
  const [selected, setSelected] = useState<CreditPlanId>();
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly');
  const [trial, setTrial] = useState<TrialStatus | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get('billing') === 'yearly') {
      setBillingPeriod('yearly');
    }
    const id = query.get('planId');
    if (isAnnualPlan(id) || id === 'pack-3') {
      setSelected(id);
    }
    fetch('/api/trial', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { ok: false, guest: r.status === 401 }))
      .then((d) => {
        if (d.ok) {
          setTrial({
            status: d.status,
            remainingDays: d.remainingDays,
            logged: true,
          });
        } else {
          setTrial({ status: d.guest ? 'logged-out' : 'error', remainingDays: 0, logged: false });
        }
      })
      .catch(() => setTrial({ status: 'error', remainingDays: 0, logged: false }));
  }, []);

  const pack3 = purchasePlans(pricing, 'monthly').find((plan) => plan.id === 'pack-3');
  const subscriptionPlans = useMemo(
    () => buildSubscriptionPlans(pricing, billingPeriod),
    [pricing, billingPeriod],
  );

  function select(period: BillingPeriod, planId?: CreditPlanId) {
    setBillingPeriod(period);
    setSelected(planId);
    window.history.replaceState(
      null,
      '',
      purchasePath('/pricing', {
        fromPricing: true,
        yearlyPricing: period === 'yearly',
        ...(planId ? { selectedPlanId: planId } : {}),
      }),
    );
  }

  if (pricingLoading) {
    return <p role="status">در حال دریافت قیمت‌ها…</p>;
  }
  if (pricingError) {
    return <p role="alert">{pricingError}</p>;
  }

  const getCheckoutLabel = (planId: string, defaultLabel: string) => {
    if (!billingActive) {
      return 'به‌زودی فعال می‌شود';
    }
    if (loading === planId) {
      return 'در حال اتصال...';
    }
    return defaultLabel;
  };

  return (
    <div className="space-y-10">
      <section className="text-center space-y-3">
        <h1 className="text-3xl md:text-4xl font-black text-(--text-primary)">
          قیمت‌گذاری ساده و شفاف
        </h1>
        <p className="mx-auto max-w-2xl text-(--text-secondary)">
          ابزارهای پایه همیشه رایگان هستند. خروجی حرفه‌ای را بدون اشتراک ماهانه بخرید.
        </p>
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-3 text-xs text-(--text-muted)">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-(--border-light) bg-(--surface-1) px-3 py-1.5">
            <span className="text-success" aria-hidden="true">
              ✓
            </span>
            پرداخت امن زرین‌پال
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-(--border-light) bg-(--surface-1) px-3 py-1.5">
            <span className="text-success" aria-hidden="true">
              ✓
            </span>
            پردازش محلی — بدون ارسال سند
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-(--border-light) bg-(--surface-1) px-3 py-1.5">
            <span className="text-success" aria-hidden="true">
              ✓
            </span>
            {pack3
              ? `${pack3.title} با قیمت ${formatPrice(pack3.price)} تومان`
              : 'تعرفه‌های اشتراک'}
          </span>
        </div>
        <CheckoutNotice notice={notice} />
      </section>

      <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-6 space-y-4">
        <h2 className="text-lg font-bold text-(--text-primary)">مقایسه نسخه رایگان و حرفه‌ای</h2>
        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div className="space-y-2">
            <div className="font-bold text-(--text-primary)">نسخه رایگان</div>
            <div className="flex items-start gap-2">
              <span className="text-success">✓</span>
              <span>تمام ابزارهای پایه</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-success">✓</span>
              <span>خروجی با واترمارک</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-success">✓</span>
              <span>بدون ثبت‌نام</span>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-primary">نسخه حرفه‌ای</div>
            <div className="flex items-start gap-2">
              <span className="text-primary">✦</span>
              <span>خروجی بدون واترمارک</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-primary">✦</span>
              <span>قالب‌های حرفه‌ای</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-primary">✦</span>
              <span>خروجی Word</span>
            </div>
          </div>
        </div>
      </section>

      {trial?.logged ? <CreditBalancePanel pricing={pricing} /> : null}
      {pack3 ? (
        <section className="space-y-4">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-black text-(--text-primary)">خرید تکی</h2>
            <p className="text-sm text-(--text-secondary)">بسته اعتباری بدون اشتراک ماهانه</p>
          </div>
          <div className="rounded-lg border-2 border-primary bg-(--surface-1) p-6 space-y-5 relative shadow-strong">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-sm font-bold text-(--text-inverted)">
              بهترین شروع
            </div>
            <div className="space-y-2 text-center">
              <h3 className="text-xl font-bold text-(--text-primary)">{pack3.title}</h3>
              {selected === 'pack-3' && (
                <p className="text-sm font-bold text-primary">انتخاب شما</p>
              )}
              <div className="flex items-baseline justify-center gap-1">
                <span className="text-3xl font-black text-primary">{formatPrice(pack3.price)}</span>
                <span className="text-sm text-(--text-muted)">تومان</span>
              </div>
              <p className="text-xs text-success font-semibold">بدون اشتراک ماهانه • بدون تعهد</p>
            </div>
            <ul className="space-y-2 text-sm">
              <li className="flex items-start gap-2">
                <span className="text-success">✓</span>
                <span>۳ اعتبار برای خروجی حرفه‌ای PDF یا Word</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success">✓</span>
                <span>بدون واترمارک</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success">✓</span>
                <span>فاکتور، رزومه و گواهی هرکدام ۱ اعتبار و هر قرارداد ۲ اعتبار</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success">✓</span>
                <span>محتوای سند در مرورگر می‌ماند. مصرف اعتبار در حساب ثبت می‌شود.</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                select('monthly', pack3.id);
                void handleCheckout(pack3, 'monthly');
              }}
              disabled={blocked}
              className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-3 text-sm font-bold text-(--text-inverted) transition-all hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {getCheckoutLabel(pack3.id, 'خرید بسته ۳ اعتباری')}
            </button>
          </div>
        </section>
      ) : null}

      <section className="text-center">
        <div className="inline-flex rounded-md border border-(--border-light) bg-(--surface-1) p-1">
          <button
            type="button"
            disabled={loading !== null}
            aria-pressed={billingPeriod === 'monthly'}
            onClick={() => select('monthly')}
            className={`rounded-sm px-6 py-2 text-sm font-bold transition-all ${
              billingPeriod === 'monthly'
                ? 'bg-primary text-(--text-inverted)'
                : 'text-(--text-secondary) hover:text-(--text-primary)'
            }`}
          >
            ماهانه
          </button>
          <button
            type="button"
            disabled={loading !== null}
            aria-pressed={billingPeriod === 'yearly'}
            onClick={() => select('yearly')}
            className={`rounded-sm px-6 py-2 text-sm font-bold transition-all ${
              billingPeriod === 'yearly'
                ? 'bg-primary text-(--text-inverted)'
                : 'text-(--text-secondary) hover:text-(--text-primary)'
            }`}
          >
            سالانه
            <span className="ms-1 inline-flex items-center rounded-full bg-success/10 px-1.5 py-0.5 text-[10px] font-bold text-success">
              صرفه‌جویی
            </span>
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-black text-(--text-primary)">اشتراک ماهانه/سالانه</h2>
          <p className="text-sm text-(--text-secondary)">
            برای استفاده حرفه‌ای مداوم — خروجی بیشتر، قالب‌های ویژه
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {subscriptionPlans.map((plan) => (
            <div
              key={plan.id}
              className={`card rounded-lg border p-6 space-y-5 relative ${
                plan.recommended ? 'border-primary shadow-strong' : 'border-(--border-light)'
              }`}
            >
              {plan.recommended ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-bold text-(--text-inverted)">
                  پیشنهادی
                </div>
              ) : null}
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-(--text-primary)">{plan.title}</h2>
                {selected === plan.id && (
                  <p className="text-sm font-bold text-primary">انتخاب شما</p>
                )}
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black text-(--text-primary)">
                    {plan.priceLabel}
                  </span>
                </div>
                {billingPeriod === 'yearly' ? (
                  <p className="text-xs text-(--text-muted)">
                    پرداخت یکجا برای ۳۶۵ روز؛ تمدید دستی، بدون برداشت خودکار.
                  </p>
                ) : null}
                {plan.monthlyLabel ? (
                  <p className="text-xs text-success font-semibold">{plan.monthlyLabel}</p>
                ) : null}
                <p className="text-xs text-(--text-muted)">
                  هر قرارداد ۲ اعتبار و هر خروجی عادی ۱ اعتبار مصرف می‌کند.
                </p>
              </div>
              <ul className="space-y-2 text-sm">
                <li className="flex items-start gap-2">
                  <span className="text-success">✓</span>
                  <span>{plan.monthlyCredits.toLocaleString('fa-IR')} اعتبار در ماه</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-success">✓</span>
                  <span>حداکثر {plan.dailyLimit.toLocaleString('fa-IR')} خروجی در روز</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-success">✓</span>
                  <span>پردازش محلی در مرورگر</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => {
                  select(billingPeriod, plan.id);
                  void handleCheckout(plan, billingPeriod);
                }}
                disabled={
                  !billingActive || blocked || (billingPeriod === 'yearly' && !annualActive)
                }
                className={`inline-flex w-full items-center justify-center rounded-md px-4 py-2.5 text-sm font-bold transition-all border ${
                  plan.recommended
                    ? 'bg-primary text-(--text-inverted) border-primary'
                    : 'border-(--border-light) bg-(--surface-1) text-(--text-primary) hover:border-primary'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {billingPeriod === 'yearly' && !annualActive
                  ? 'خرید سالانه فعلاً غیرفعال است'
                  : getCheckoutLabel(plan.id, 'خرید اشتراک')}
              </button>
            </div>
          ))}
        </div>
      </section>

      <p className="text-center text-sm text-(--text-muted)">
        خرید اعتبار تکمیلی برای اشتراک فعال فعلاً در دسترس نیست.
      </p>

      {trial?.status === 'error' && (
        <p role="status" className="text-center text-sm text-(--text-muted)">
          بررسی وضعیت هدیه ممکن نیست. مانده اعتبار را در حساب بررسی کنید.
        </p>
      )}
      {trial?.status === 'pending' && (
        <p role="status" className="text-center text-sm text-(--text-muted)">
          برای بررسی اعتبار قابل استفاده، وضعیت خروجی قبلی را در حساب ببینید.
        </p>
      )}
      {trial?.status === 'logged-out' ? (
        <section className="rounded-lg border-2 border-success bg-success/5 p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-(--text-primary)">هدیه ثبت‌نام</h2>
          <p className="text-sm text-(--text-secondary)">
            با تکمیل ثبت‌نام از طریق لینک ایمیل، حساب‌های جدید واجد شرایط ۱ اعتبار هدیه برای ۷ روز
            دریافت می‌کنند. این هدیه به‌تنهایی برای قرارداد ۲ اعتباری کافی نیست.
          </p>
          <a
            href={
              selected !== undefined || billingPeriod === 'yearly'
                ? purchasePath('/account', {
                    fromPricing: true,
                    yearlyPricing: billingPeriod === 'yearly',
                    ...(selected ? { selectedPlanId: selected } : {}),
                  })
                : '/account'
            }
            className="inline-flex items-center justify-center rounded-md bg-success px-6 py-3 text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ساخت حساب و بررسی شرایط هدیه
          </a>
        </section>
      ) : null}

      {trial?.status === 'available' ? (
        <section className="rounded-lg border border-success bg-success/5 p-4 text-center">
          <p className="text-sm text-success font-semibold">
            ۱ اعتبار هدیه برای یک خروجی عادی آماده استفاده است — {trial.remainingDays} روز
            باقی‌مانده
          </p>
        </section>
      ) : null}

      {trial?.status === 'consumed' ? (
        <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4 text-center">
          <p className="text-sm text-(--text-secondary)">خروجی حرفه‌ای هدیه شما استفاده شده است.</p>
        </section>
      ) : null}

      {trial?.status === 'expired' ? (
        <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4 text-center">
          <p className="text-sm text-(--text-secondary)">
            اعتبار ۷ روزه هدیه شما به پایان رسیده است.
          </p>
        </section>
      ) : null}

      <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-6 space-y-4">
        <h2 className="text-xl font-bold text-(--text-primary)">سؤالات متداول</h2>
        <div className="space-y-3 text-sm text-(--text-secondary)">
          <div>
            <p className="font-bold text-(--text-primary)">آیا استفاده پایه واقعاً رایگان است؟</p>
            <p>
              بله، تمام ابزارهای پایه رایگان هستند. فقط خروجی بدون واترمارک نیاز به خرید اعتبار
              دارد.
            </p>
          </div>
          {pack3 ? (
            <div>
              <p className="font-bold text-(--text-primary)">
                آیا بدون اشتراک هم می‌توانم خروجی حرفه‌ای بگیرم؟
              </p>
              <p>
                بله، بسته ۳ اعتباری {pricing.pack3PriceFormatted} تومان است و نیازی به اشتراک ماهانه
                ندارد. خروجی بدون واترمارک فاکتور، رزومه یا گواهی ۱ اعتبار و هر قرارداد ۲ اعتبار
                مصرف می‌کند.
              </p>
            </div>
          ) : null}
          <div>
            <p className="font-bold text-(--text-primary)">چه زمانی به اشتراک نیاز دارم؟</p>
            <p>
              برای استفاده مداوم، تعداد اعتبار ماهانه و سقف روزانه هر طرح را با نیاز خود مقایسه
              کنید. با ۳ اعتبار می‌توانید یک قرارداد و یک رزومه، یا سه خروجی یک‌اعتباری بگیرید.
            </p>
          </div>
          <div>
            <p className="font-bold text-(--text-primary)">آیا اطلاعات من ذخیره می‌شود؟</p>
            <p>
              متن قرارداد و رزومه در مرورگر پردازش می‌شود. اطلاعات حساب، تراکنش و مصرف اعتبار روی
              سرور ثبت می‌شود. در ابزارهای هوش مصنوعی ممکن است داده برای پردازش به سرویس مربوط ارسال
              شود.
            </p>
          </div>
          <div>
            <p className="font-bold text-(--text-primary)">پرداخت چگونه انجام می‌شود؟</p>
            <p>
              پرداخت از درگاه امن زرین‌پال انجام می‌شود. پس از تأیید، اعتبار خروجی یا اشتراک شما
              فعال می‌شود.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
