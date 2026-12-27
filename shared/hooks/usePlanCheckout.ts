'use client';

import { useEffect, useRef, useState } from 'react';
import { isFeatureEnabled } from '@/lib/features/availability';
import { isAnnualCheckoutEnabled } from '@/lib/pricing/annual-rollout';
import type { CreditPlan } from '@/lib/pricing/exportCredits';
import { purchasePath, quote, type BillingPeriod } from '@/lib/pricing/purchase';

type Notice =
  | { message: string; action?: 'account' | 'refresh' }
  | { message: string; action: 'continue'; href: string };

export function usePlanCheckout({ preserveDocument = false }: { preserveDocument?: boolean } = {}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const pending = useRef<AbortController | null>(null);
  const billingActive = isFeatureEnabled('checkout');
  const annualActive = isAnnualCheckoutEnabled();
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );

  const handleCheckout = async (
    plan: Pick<CreditPlan, 'id' | 'price' | 'periodDays'>,
    period: BillingPeriod = 'monthly',
  ) => {
    if (
      pending.current !== null ||
      notice?.action !== undefined ||
      billingActive === false ||
      (period === 'yearly' && !annualActive)
    ) {
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setLoading(plan.id);
    setNotice(null);
    const signal = controller.signal;
    let sent = false;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    const followup = {
      message: 'وضعیت خرید قبلی روشن نیست. دوباره پرداخت نکنید و وضعیت را در حساب بررسی کنید.',
      action: 'account',
    } as const;
    const navigate = (href: string, message: string) => {
      if (preserveDocument) {
        setNotice({ message, action: 'continue', href });
      } else {
        window.location.href = href;
      }
    };
    const login = () =>
      navigate(
        purchasePath('/account', {
          fromPricing: true,
          yearlyPricing: period === 'yearly',
          selectedPlanId: plan.id,
        }),
        'ادامهٔ ورود و بررسی طرح در برگهٔ جدید',
      );
    try {
      const me = await fetch('/api/auth/me?include=subscription', { cache: 'no-store', signal });
      if (signal.aborted) {
        return;
      }
      if (me.status === 401) {
        return login();
      }
      if (!me.ok) {
        setNotice({ message: 'بررسی نشست حساب ناموفق بود. لطفاً دوباره تلاش کنید.' });
        return;
      }
      const account = await me.json();
      if (account.subscriptionState !== 'verified' || account.awaitingFulfillment !== false) {
        setNotice(followup);
        return;
      }
      if (signal.aborted) {
        return;
      }
      sent = true;
      const response = await fetch('/api/subscription/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        signal,
        body: JSON.stringify(quote(plan, period)),
      });
      if (signal.aborted) {
        return;
      }
      if (response.status === 401) {
        return login();
      }
      const data = await response.json();
      if (signal.aborted) {
        return;
      }
      const redirect = data.payUrl ?? data.checkoutUrl;
      if (response.ok && data.ok && redirect) {
        navigate(redirect, 'ادامهٔ پرداخت در برگهٔ جدید');
        return;
      }
      const message = data.errors?.[0] || data.error || 'خطا در ایجاد درخواست پرداخت.';
      if (data.code === 'PRICE_QUOTE_CHANGED') {
        setNotice({ message, action: 'refresh' });
      } else if (
        data.code === 'PAYMENT_FOLLOWUP_REQUIRED' ||
        data.code === 'PAYMENT_STATUS_UNAVAILABLE'
      ) {
        setNotice({ message, action: 'account' });
      } else if (response.status >= 500 || (response.ok && data.ok !== false)) {
        setNotice(followup);
      } else {
        setNotice({ message });
      }
    } catch {
      setNotice(
        sent ? followup : { message: 'بررسی نشست حساب ناموفق بود. لطفاً دوباره تلاش کنید.' },
      );
    } finally {
      window.clearTimeout(timeout);
      pending.current = null;
      setLoading(null);
    }
  };

  return {
    loading,
    notice,
    handleCheckout,
    annualActive,
    billingActive,
    blocked: !billingActive || !!notice?.action || loading !== null,
  };
}
