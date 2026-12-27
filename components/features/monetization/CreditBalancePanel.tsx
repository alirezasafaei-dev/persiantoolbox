'use client';

import { useEffect, useState } from 'react';
import { getCleanExportCreditCost } from '@/lib/export-products';
import { CREDIT_PLANS, RETRY_WINDOW_MINUTES } from '@/lib/pricing/exportCredits';
import { planTitle } from '@/lib/pricing/purchase';
import type { PublicPricingConfig } from '@/lib/pricing/pricingConfig';
import { formatDate } from './account-utils';

type Balance = {
  planId: string;
  expiresAt?: number | null;
  creditsRemaining: number;
  monthlyLimit: number;
  monthlyUsed: number;
  dailyLimit: number;
  dailyUsed: number;
};

function validBalance(value: unknown, planId?: string): value is Balance {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const b = value as Balance & { ok?: boolean; planId?: string };
  return (
    b.ok === true &&
    (planId === undefined || b.planId === planId) &&
    (b.planId === 'trial' || CREDIT_PLANS.some((plan) => plan.id === b.planId)) &&
    (b.planId === 'free'
      ? (b.expiresAt === undefined || b.expiresAt === null) &&
        b.monthlyLimit === 0 &&
        b.dailyLimit === 0
      : (planId !== undefined && b.expiresAt === undefined) ||
        (typeof b.expiresAt === 'number' &&
          Number.isSafeInteger(b.expiresAt) &&
          b.expiresAt > Date.now() &&
          b.expiresAt <= 8640000000000000)) &&
    [b.creditsRemaining, b.monthlyLimit, b.monthlyUsed, b.dailyLimit, b.dailyUsed].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
    b.creditsRemaining === Math.max(0, b.monthlyLimit - b.monthlyUsed)
  );
}

const fa = (n: number) => n.toLocaleString('fa-IR');

export default function CreditBalancePanel({
  planId,
  pricing,
}: {
  planId?: string;
  pricing?: PublicPricingConfig;
}) {
  const [attempt, setAttempt] = useState(0);
  const [balance, setBalance] = useState<Balance | 'error' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 8000);
    async function readBalance() {
      try {
        const response = await fetch('/api/credits/balance', {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const value: unknown = response.ok ? await response.json() : null;
        if (active) {
          setBalance(validBalance(value, planId) ? value : 'error');
        }
      } catch {
        if (active) {
          setBalance('error');
        }
      } finally {
        clearTimeout(timer);
      }
    }
    void readBalance();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, planId]);

  return (
    <section
      aria-label="اعتبار خروجی"
      className="space-y-3 border-t border-(--border) pt-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-(--text-primary)">اعتبار خروجی</h3>
        <button
          type="button"
          className="min-h-11 text-primary underline underline-offset-4 disabled:opacity-60"
          disabled={balance === null}
          onClick={() => {
            setBalance(null);
            setAttempt((n) => n + 1);
          }}
        >
          به‌روزرسانی اعتبار
        </button>
      </div>
      <div aria-live="polite" aria-busy={balance === null} className="text-(--text-muted)">
        {balance === null && <p>در حال بررسی مانده اعتبار…</p>}
        {balance === 'error' && <p>مانده اعتبار قابل بررسی نیست. کمی بعد دوباره تلاش کنید.</p>}
        {balance && balance !== 'error' ? (
          <>
            {pricing ? (
              <p className="mb-2">
                {planTitle(pricing, balance.planId)}
                {balance.expiresAt
                  ? ` • انقضا ${formatDate(balance.expiresAt)}`
                  : ' • بدون تاریخ انقضا'}
              </p>
            ) : null}
            <dl className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl bg-(--surface-2) p-3">
                <dt>اعتبار باقی‌مانده</dt>
                <dd className="mt-1 text-base font-bold text-(--text-primary)">
                  {fa(balance.creditsRemaining)} از {fa(balance.monthlyLimit)} اعتبار
                </dd>
              </div>
              <div className="rounded-xl bg-(--surface-2) p-3">
                <dt>مصرف امروز</dt>
                <dd className="mt-1 text-base font-bold text-(--text-primary)">
                  {fa(balance.dailyUsed)} از {fa(balance.dailyLimit)} خروجی
                </dd>
              </div>
            </dl>
          </>
        ) : null}
      </div>
      <p className="text-xs leading-6 text-(--text-secondary)">
        {balance && balance !== 'error' && balance.planId === 'free'
          ? 'حساب رایگان اعتبار فعال و تاریخ انقضا ندارد. سهمیهٔ روزانهٔ ابزارها جداست. '
          : null}
        قراردادها {fa(getCleanExportCreditCost('lease-agreement'))} اعتبار و هر خروجی فاکتور، رزومه
        یا گواهی {fa(getCleanExportCreditCost('career'))} اعتبار مصرف می‌کنند. تکرار خروجی همان
        ابزار تا {fa(RETRY_WINDOW_MINUTES)} دقیقه پس از اولین خروجی موفق، اعتبار دیگری مصرف نمی‌کند.
      </p>
    </section>
  );
}
