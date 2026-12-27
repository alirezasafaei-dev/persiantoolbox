'use client';

import { Card, Button } from '@/components/ui';
import Link from 'next/link';
import type { PlanId } from '@/lib/subscriptionPlans';
import type { CreditPlan } from '@/lib/pricing/exportCredits';
import { planTitle, type BillingPeriod } from '@/lib/pricing/purchase';
import type { PublicPricingConfig } from '@/lib/pricing/pricingConfig';
import CheckoutNotice from '../pricing/CheckoutNotice';
import type { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import type { SubscriptionInfo } from './account-utils';
import { formatDate } from './account-utils';
import CreditBalancePanel from './CreditBalancePanel';

interface SubscriptionSectionProps {
  subscription: SubscriptionInfo | null;
  subscriptionVerified: boolean;
  awaitingFulfillment: boolean;
  onRetrySubscription: () => void;
  onRecoverPayments: () => void;
  recoveryLoading: boolean;
  recoveryNotice: string | null;
  planId: PlanId | '';
  setPlanId: (id: PlanId) => void;
  handleCheckout: () => Promise<void>;
  checkoutLoading?: boolean;
  checkoutBlocked?: boolean;
  pricing?: PublicPricingConfig | null;
  plans?: CreditPlan[];
  period?: BillingPeriod;
  priceError?: string | null;
  notice?: ReturnType<typeof usePlanCheckout>['notice'];
}

export default function SubscriptionSection({
  subscription,
  subscriptionVerified,
  awaitingFulfillment,
  onRetrySubscription,
  onRecoverPayments,
  recoveryLoading,
  recoveryNotice,
  planId,
  setPlanId,
  handleCheckout,
  checkoutLoading = false,
  checkoutBlocked = false,
  pricing = null,
  plans = [],
  period = 'monthly',
  priceError = null,
  notice = null,
}: SubscriptionSectionProps) {
  const active = subscription?.status === 'active' ? subscription : null;
  const selection = plans.find((plan) => plan.id === planId);
  return (
    <section className="grid gap-4 md:grid-cols-2">
      <Card className="p-6 space-y-3">
        <div className="text-lg font-bold text-(--text-primary)">وضعیت اشتراک</div>
        {!subscriptionVerified ? (
          <div className="space-y-2 text-sm text-(--text-muted)">
            <p role="status">
              وضعیت اشتراک قابل تأیید نیست. اگر پرداخت کرده‌اید، دوباره پرداخت نکنید.
            </p>
            <Button type="button" variant="secondary" onClick={onRetrySubscription}>
              بررسی دوبارهٔ اشتراک
            </Button>
          </div>
        ) : awaitingFulfillment ? (
          <div className="space-y-2 text-sm text-(--text-muted)">
            <p role="status">
              پرداخت قبلی نیاز به بررسی دارد. می‌توانید آن را در تاریخچهٔ پرداخت‌ها ادامه دهید یا
              وضعیتش را بررسی کنید.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={onRecoverPayments}
              disabled={recoveryLoading}
            >
              {recoveryLoading ? 'در حال بررسی درگاه...' : 'بررسی دوبارهٔ وضعیت'}
            </Button>
            <a href="#payment-history" className="block text-primary underline">
              مشاهدهٔ تاریخچهٔ پرداخت‌ها
            </a>
            <Link href="/support" className="block text-primary underline">
              پیگیری از پشتیبانی
            </Link>
          </div>
        ) : subscription ? (
          <div className="text-sm text-(--text-muted) space-y-1">
            <div className="font-bold text-(--text-primary)">
              {planTitle(pricing, subscription.planId)}
            </div>
            <div>
              {subscription.status === 'active' ? 'فعال' : 'غیرفعال'} تا{' '}
              {formatDate(subscription.expiresAt)}
            </div>
          </div>
        ) : (
          <div className="text-sm text-(--text-muted)">اشتراکی فعال نیست.</div>
        )}
        {subscriptionVerified ? (
          <CreditBalancePanel
            key={active ? [active.id, active.planId, active.expiresAt].join('-') : 'free'}
            planId={active?.planId ?? 'free'}
          />
        ) : null}
        {recoveryNotice ? (
          <p role="status" className="text-sm text-(--text-muted)">
            {recoveryNotice}
          </p>
        ) : null}
      </Card>

      <Card className="p-6 space-y-3">
        <div className="text-lg font-bold text-(--text-primary)">شروع اشتراک</div>
        <p className="text-sm text-(--text-muted)">
          {period === 'yearly'
            ? 'پرداخت یکجا برای ۳۶۵ روز، با تمدید دستی و بدون برداشت خودکار.'
            : 'اعتبار این خرید ۳۰ روز است.'}{' '}
          <Link
            href={period === 'yearly' ? '/pricing' : '/pricing?billing=yearly'}
            className="text-primary underline"
          >
            {period === 'yearly' ? 'تعرفه‌های ماهانه' : 'تعرفه‌های سالانه'}
          </Link>
        </p>
        <label htmlFor="plan-select" className="space-y-2 text-sm text-(--text-primary)">
          انتخاب پلن
          <select
            id="plan-select"
            className="input w-full px-4 py-3 bg-(--surface-1) border border-(--border-light) rounded-md"
            value={selection ? planId : ''}
            disabled={!pricing || !plans.length || checkoutLoading}
            onChange={(event) => setPlanId(event.target.value as PlanId)}
          >
            {!selection && (
              <option value="" disabled>
                {pricing ? 'طرح دیگری انتخاب کنید' : 'قیمت‌ها در دسترس نیستند'}
              </option>
            )}
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title} - {plan.price.toLocaleString('fa-IR')} تومان
              </option>
            ))}
          </select>
        </label>
        {selection ? (
          <p className="text-sm leading-7 text-(--text-secondary)">
            {selection.title} • {selection.price.toLocaleString('fa-IR')} تومان برای{' '}
            {selection.periodDays.toLocaleString('fa-IR')} روز •{' '}
            {selection.monthlyCredits.toLocaleString('fa-IR')} اعتبار
            {selection.id === 'pack-3' ? ' در کل بسته' : ' در ماه'}، حداکثر{' '}
            {selection.dailyLimit.toLocaleString('fa-IR')} خروجی در روز.
          </p>
        ) : null}
        {priceError ? (
          <p role="alert" className="text-sm text-danger">
            {priceError}
          </p>
        ) : null}
        <CheckoutNotice notice={notice} />
        <Button
          type="button"
          onClick={handleCheckout}
          disabled={
            !selection ||
            checkoutBlocked ||
            checkoutLoading ||
            recoveryLoading ||
            !subscriptionVerified ||
            awaitingFulfillment
          }
        >
          {checkoutLoading ? 'در حال پردازش...' : 'پرداخت و فعال‌سازی'}
        </Button>
      </Card>
    </section>
  );
}
