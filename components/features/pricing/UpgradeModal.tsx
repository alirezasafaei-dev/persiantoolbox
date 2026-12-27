'use client';

import { useState } from 'react';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import { purchasePlans } from '@/lib/pricing/purchase';
import { formatPrice } from '@/lib/pricing/exportCredits';
import { getExportProductConfig, type ExportProduct } from '@/lib/export-products';
import { trackExportFunnel, ANALYTICS_EVENTS } from '@/shared/analytics/events';
import { usePricingConfig } from '@/shared/hooks/usePricingConfig';
import CheckoutNotice from './CheckoutNotice';
import PurchaseDialog from './PurchaseDialog';
import CreditBalancePanel from '../monetization/CreditBalancePanel';

type UpgradeModalProps = {
  product: ExportProduct;
  onClose: () => void;
};

export default function UpgradeModal({ product, onClose }: UpgradeModalProps) {
  const { isPremium, planId } = useSubscriptionStatus();
  const [revision, setRevision] = useState(0);
  const config = getExportProductConfig(product);
  return (
    <PurchaseDialog label="خروجی حرفه‌ای" onClose={onClose}>
      <div className="space-y-2 rounded-lg bg-(--surface-2) p-4 text-sm">
        <p>
          خروجی بدون واترمارک {config.label} به {config.cleanExportCredits.toLocaleString('fa-IR')}{' '}
          اعتبار نیاز دارد.
        </p>
        <p>خرید در برگهٔ جداگانه ادامه پیدا می‌کند تا اطلاعات فرم در این صفحه بماند.</p>
      </div>
      {isPremium && planId ? (
        <CreditBalancePanel planId={planId} />
      ) : (
        <Offers
          product={product}
          key={revision}
          onRefresh={() => setRevision((current) => current + 1)}
        />
      )}
    </PurchaseDialog>
  );
}

function Offers({ product, onRefresh }: { product: ExportProduct; onRefresh: () => void }) {
  const { pricing, loading, error } = usePricingConfig();
  const checkout = usePlanCheckout({ preserveDocument: true });
  const plans =
    loading || error
      ? []
      : purchasePlans(pricing, 'monthly').filter(
          (plan) => plan.id === 'pack-3' || plan.id === 'basic',
        );

  return (
    <>
      {loading ? <p role="status">در حال دریافت قیمت‌ها…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!loading && !error && !plans.length && <p>در حال حاضر طرحی برای خرید موجود نیست.</p>}
      {plans.map((plan) => (
        <button
          type="button"
          key={plan.id}
          disabled={checkout.blocked}
          className="w-full rounded-lg border border-primary px-4 py-3 text-sm font-bold text-primary hover:bg-(--surface-2) disabled:opacity-60"
          onClick={() => {
            trackExportFunnel(ANALYTICS_EVENTS.CHECKOUT_START, {
              product,
              format: 'pdf',
              source: 'upgrade-modal',
              planId: plan.id,
            });
            void checkout.handleCheckout(plan);
          }}
        >
          {checkout.loading === plan.id
            ? 'در حال بررسی…'
            : (plan.id === 'basic' ? 'اشتراک ' : '') + plan.title}
          <span className="mt-1 block font-normal">
            {formatPrice(plan.price)} تومان برای {plan.periodDays.toLocaleString('fa-IR')} روز •{' '}
            {plan.monthlyCredits.toLocaleString('fa-IR')} اعتبار
          </span>
        </button>
      ))}
      <CheckoutNotice notice={checkout.notice} onRefresh={onRefresh} />
    </>
  );
}
