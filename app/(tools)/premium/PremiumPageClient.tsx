'use client';

import { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import PaymentHelp from '@/components/features/pricing/PaymentHelp';
import CheckoutNotice from '@/components/features/pricing/CheckoutNotice';
import { type SubscriptionPlan } from '@/lib/subscriptionPlans';
import { Card } from '@/components/ui';
import Button from '@/shared/ui/Button';

function formatPrice(price: number): string {
  return new Intl.NumberFormat('fa-IR').format(price);
}

type Props = {
  plans: SubscriptionPlan[];
};

export default function PremiumPageClient({ plans }: Props) {
  const { loading, blocked, notice, handleCheckout } = usePlanCheckout();
  return (
    <div className="space-y-10">
      <section className="section-surface relative overflow-hidden p-6 md:p-10 text-center">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            ارتقا به اشتراک ویژه
          </h1>
          <p className="text-base md:text-lg text-(--text-muted)">
            هر قرارداد ۲ اعتبار و هر خروجی عادی ۱ اعتبار مصرف می‌کند.
          </p>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2 max-w-4xl mx-auto">
        {plans.map((plan) => (
          <Card
            key={plan.id}
            className={`relative p-6 space-y-4 ${
              plan.tier === 'pro' ? 'border-2 border-primary' : ''
            }`}
          >
            {plan.tier === 'pro' && (
              <div className="absolute -top-3 right-4 bg-primary text-(--text-inverted) px-3 py-1 rounded-full text-xs font-bold">
                حرفه‌ای
              </div>
            )}
            <div>
              <h3 className="text-lg font-bold text-(--text-primary)">{plan.title}</h3>
              <div className="text-3xl font-black text-primary mt-2">
                {formatPrice(plan.price)} <span className="text-sm text-(--text-muted)">تومان</span>
              </div>
              <p className="text-xs text-(--text-muted) mt-1">
                {plan.periodDays.toLocaleString('fa-IR')} روز
              </p>
            </div>
            <ul className="space-y-2 text-sm text-(--text-secondary)">
              <li>
                {plan.monthlyCredits.toLocaleString('fa-IR')} اعتبار
                {plan.id === 'pack-3' ? ' در کل بسته' : ' در ماه'}
              </li>
              <li>حداکثر {plan.dailyLimit.toLocaleString('fa-IR')} خروجی در روز</li>
            </ul>
            <Button onClick={() => void handleCheckout(plan)} disabled={blocked} className="w-full">
              {loading === plan.id
                ? 'در حال پردازش...'
                : plan.id === 'pack-3'
                  ? 'خرید بسته'
                  : 'خرید اشتراک'}
            </Button>
          </Card>
        ))}
      </div>

      <CheckoutNotice notice={notice} />

      <p className="mx-auto max-w-2xl text-sm leading-7 text-(--text-secondary)">
        <PaymentHelp />
      </p>
    </div>
  );
}
