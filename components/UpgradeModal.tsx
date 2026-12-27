'use client';
import { usePricingConfig } from '@/shared/hooks/usePricingConfig';
import { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import { purchasePlans } from '@/lib/pricing/purchase';
import { formatPrice } from '@/lib/pricing/exportCredits';
import PurchaseDialog from '@/components/features/pricing/PurchaseDialog';
import CheckoutNotice from '@/components/features/pricing/CheckoutNotice';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingUses: number;
  resetTime: string;
}

export default function UpgradeModal({ isOpen, ...props }: UpgradeModalProps) {
  return isOpen ? <UsageOffers {...props} /> : null;
}

function UsageOffers({ onClose, remainingUses, resetTime }: Omit<UpgradeModalProps, 'isOpen'>) {
  const { pricing, loading, error } = usePricingConfig();
  const checkout = usePlanCheckout();
  const plans =
    loading || error
      ? []
      : purchasePlans(pricing, 'monthly').filter(
          (plan) => plan.id === 'basic' || plan.id === 'pro',
        );
  return (
    <PurchaseDialog label="ارتقای حساب" onClose={onClose}>
      <p className="rounded-lg bg-(--surface-2) p-4 text-sm">
        <span>
          {remainingUses > 0
            ? `از سهمیهٔ امروز ${remainingUses.toLocaleString('fa-IR')} استفاده باقی مانده است.`
            : 'سقف استفاده رایگان امروز تمام شده است.'}
        </span>{' '}
        زمان بازنشانی سهمیه {resetTime} است. اعتبار خروجی حرفه‌ای جداگانه محاسبه می‌شود.
      </p>
      {loading ? <p role="status">در حال دریافت قیمت‌ها…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {plans.map((plan) => (
        <button
          type="button"
          key={plan.id}
          disabled={checkout.blocked}
          onClick={() => void checkout.handleCheckout(plan)}
          className="w-full rounded-lg border border-primary px-4 py-3 text-sm font-bold text-primary disabled:opacity-60"
        >
          {checkout.loading === plan.id
            ? 'در حال بررسی…'
            : `ارتقا به ${plan.title} (${formatPrice(plan.price)} تومان)`}
          <span className="mt-1 block font-normal">
            {plan.monthlyCredits.toLocaleString('fa-IR')} اعتبار برای{' '}
            {plan.periodDays.toLocaleString('fa-IR')} روز • سقف روزانه{' '}
            {plan.dailyLimit.toLocaleString('fa-IR')} خروجی
          </span>
        </button>
      ))}
      <CheckoutNotice notice={checkout.notice} />
      <button
        type="button"
        onClick={onClose}
        className="min-h-11 w-full text-sm text-(--text-secondary)"
      >
        بعداً
      </button>
    </PurchaseDialog>
  );
}
