'use client';

import { Card, Button } from '@/components/ui';
import Link from 'next/link';
import { SUBSCRIPTION_PLANS, type PlanId } from '@/lib/subscriptionPlans';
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
  planId: PlanId;
  setPlanId: (id: PlanId) => void;
  handleCheckout: () => Promise<void>;
  checkoutLoading?: boolean;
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
}: SubscriptionSectionProps) {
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
              {subscription.planId === 'trial'
                ? 'هدیه ثبت‌نام'
                : (SUBSCRIPTION_PLANS.find((plan) => plan.id === subscription.planId)?.title ??
                  'اشتراک')}
            </div>
            <div>
              {subscription.status === 'active' ? 'فعال' : 'غیرفعال'} تا{' '}
              {formatDate(subscription.expiresAt)}
            </div>
          </div>
        ) : (
          <div className="text-sm text-(--text-muted)">اشتراکی فعال نیست.</div>
        )}
        {subscriptionVerified && subscription?.status === 'active' ? (
          <CreditBalancePanel
            key={`${subscription.id}-${subscription.planId}-${subscription.expiresAt}`}
            planId={subscription.planId}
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
          خرید یا تمدید ۳۰روزه. برای پرداخت یک‌جای ۳۶۵روزه،{' '}
          <Link href="/pricing?billing=yearly" className="text-primary underline">
            تعرفه‌های سالانه
          </Link>{' '}
          را ببینید.
        </p>
        <label htmlFor="plan-select" className="space-y-2 text-sm text-(--text-primary)">
          انتخاب پلن
          <select
            id="plan-select"
            className="input w-full px-4 py-3 bg-(--surface-1) border border-(--border-light) rounded-md"
            value={planId}
            onChange={(event) => setPlanId(event.target.value as PlanId)}
          >
            {SUBSCRIPTION_PLANS.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title} - {plan.price.toLocaleString('fa-IR')} تومان
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          onClick={handleCheckout}
          disabled={
            checkoutLoading || recoveryLoading || !subscriptionVerified || awaitingFulfillment
          }
        >
          {checkoutLoading ? 'در حال پردازش...' : 'پرداخت و فعال‌سازی'}
        </Button>
      </Card>
    </section>
  );
}
