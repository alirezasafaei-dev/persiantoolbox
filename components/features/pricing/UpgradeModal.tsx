'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import { formatPrice } from '@/lib/pricing/exportCredits';
import type { ExportProduct } from '@/lib/export-products';
import { getExportProductConfig } from '@/lib/export-products';
import { trackExportFunnel, ANALYTICS_EVENTS } from '@/shared/analytics/events';
import { usePricingConfig } from '@/shared/hooks/usePricingConfig';

type UpgradeModalProps = {
  product: ExportProduct;
  onClose: () => void;
  onUpgradeSuccess: () => void;
};

export default function UpgradeModal({ product, onClose, onUpgradeSuccess }: UpgradeModalProps) {
  const { isPremium } = useSubscriptionStatus();
  const { pricing } = usePricingConfig();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsPaymentFollowup, setNeedsPaymentFollowup] = useState(false);

  const productConfig = getExportProductConfig(product);
  const productLabel = productConfig.label;
  const pack3 = pricing.plans.find((plan) => plan.id === 'pack-3');
  const basic = pricing.plans.find((plan) => plan.id === 'basic');

  async function handleCheckout(planId: string) {
    setLoading(true);
    setError(null);
    trackExportFunnel(ANALYTICS_EVENTS.CHECKOUT_START, {
      product,
      format: 'pdf',
      source: 'upgrade-modal',
      planId,
    });

    try {
      const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (!meRes.ok) {
        window.location.href = '/account';
        return;
      }

      const res = await fetch('/api/subscription/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ planId }),
      });

      const data = await res.json();
      const redirectUrl = data.payUrl ?? data.checkoutUrl;
      if (data.ok && redirectUrl) {
        window.location.href = redirectUrl;
      } else {
        const needsFollowup =
          data.code === 'PAYMENT_FOLLOWUP_REQUIRED' || data.code === 'PAYMENT_STATUS_UNAVAILABLE';
        setNeedsPaymentFollowup(needsFollowup);
        setError(
          data.errors?.[0] ||
            data.error ||
            (needsFollowup
              ? 'وضعیت پرداخت را در حساب پیگیری کنید.'
              : 'خطا در ایجاد درخواست پرداخت.'),
        );
        setLoading(false);
      }
    } catch {
      setError('خطا در اتصال به سرور پرداخت.');
      setLoading(false);
    }
  }

  if (isPremium) {
    onUpgradeSuccess();
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg border border-(--border-light) bg-(--surface-1) p-6 space-y-4">
        <div className="space-y-2">
          <h2 className="text-lg font-black text-(--text-primary)">خروجی حرفه‌ای</h2>
          <p className="text-sm text-(--text-secondary)">
            خروجی بدون واترمارک با اعتبار خروجی فعال می‌شود.
          </p>
        </div>

        <div className="rounded-md border border-(--border-light) bg-(--surface-2) p-4 space-y-3">
          <p className="text-xs text-(--text-muted)">
            محصول: <span className="font-semibold text-(--text-primary)">{productLabel}</span>
          </p>
          <p className="text-xs text-(--text-muted)">
            هزینه خروجی تمیز:{' '}
            <span className="font-semibold text-(--text-primary)">
              {productConfig.cleanExportCredits} اعتبار
            </span>
          </p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => handleCheckout('pack-3')}
            disabled={loading || needsPaymentFollowup}
            className="w-full rounded-md border-2 border-primary bg-primary px-4 py-3 text-sm font-bold text-(--text-inverted) transition-all hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'در حال اتصال...' : 'بسته ۳ اعتباری'}
            <span className="block text-xs font-normal opacity-90 mt-0.5">
              {formatPrice(pack3?.price ?? pricing.pack3Price)} تومان
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleCheckout('basic')}
            disabled={loading || needsPaymentFollowup}
            className="w-full rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm font-bold text-(--text-primary) transition-all hover:border-primary disabled:opacity-50"
          >
            اشتراک پایه
            <span className="block text-xs font-normal text-(--text-muted) mt-0.5">
              {formatPrice(basic?.price ?? 99_000)} تومان / ماه
            </span>
          </button>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        {needsPaymentFollowup ? (
          <Link href="/account" className="block text-sm text-primary underline">
            پیگیری پرداخت در حساب کاربری
          </Link>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          className="w-full text-sm text-(--text-muted) hover:text-(--text-primary)"
        >
          بستن
        </button>
      </div>
    </div>
  );
}
