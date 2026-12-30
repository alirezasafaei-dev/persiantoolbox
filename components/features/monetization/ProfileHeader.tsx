'use client';

import Link from 'next/link';
import { Button } from '@/components/ui';
import { planTitle } from '@/lib/pricing/purchase';
import type { PublicPricingConfig } from '@/lib/pricing/pricingConfig';
import type { UserInfo, SubscriptionInfo } from './account-utils';
import { formatDateShort } from './account-utils';

interface ProfileHeaderProps {
  pricing: PublicPricingConfig | null;
  user: UserInfo;
  subscription: SubscriptionInfo | null;
  logoutBusy: boolean;
  logoutError: boolean;
  accountRecoveryNotice: string | null;
  handleLogout: () => Promise<void>;
}

export default function ProfileHeader({
  pricing,
  user,
  subscription,
  logoutBusy,
  logoutError,
  accountRecoveryNotice,
  handleLogout,
}: ProfileHeaderProps) {
  return (
    <section className="section-surface p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-black text-(--text-primary)">حساب کاربری</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p dir="ltr" className="min-w-0 wrap-anywhere text-(--text-secondary)">
              {user.email}
            </p>
            {subscription && subscription.status === 'active' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--color-primary-rgb)/0.12)] px-2.5 py-0.5 text-xs font-bold text-primary">
                {subscription.planId === 'trial' || subscription.planId === 'pack-3'
                  ? 'اعتبار مدت‌دار'
                  : 'اشتراک فعال'}
              </span>
            ) : null}
            {user.role && (user.role === 'admin' || user.role === 'editor') ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--color-warning-rgb)/0.12)] px-2.5 py-0.5 text-xs font-bold text-warning">
                {user.role === 'admin' ? 'مدیر' : 'ویرایشگر'}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-(--text-muted)">
            <span className="inline-flex items-center gap-1 rounded-full bg-(--surface-2) px-2.5 py-1">
              📅 عضویت از {formatDateShort(user.createdAt)}
            </span>
            {subscription && subscription.status === 'active' ? (
              <>
                <span className="rounded-full bg-(--surface-2) px-2.5 py-1">
                  پلن: {planTitle(pricing, subscription.planId)}
                </span>
                <span className="rounded-full bg-(--surface-2) px-2.5 py-1">
                  انقضا: {formatDateShort(subscription.expiresAt)}
                </span>
              </>
            ) : null}
          </div>
          {accountRecoveryNotice ? (
            <p role="status" className="mt-2 text-sm font-semibold text-success">
              {accountRecoveryNotice}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user.role && (user.role === 'admin' || user.role === 'editor') ? (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-bold text-(--text-inverted) hover:opacity-90 transition-opacity"
            >
              <span aria-hidden="true">⚙️</span>
              <span>پنل مدیریت</span>
            </Link>
          ) : null}
          <Button
            type="button"
            variant="tertiary"
            onClick={handleLogout}
            disabled={logoutBusy}
            aria-busy={logoutBusy}
          >
            {logoutBusy ? 'در حال خروج…' : 'خروج'}
          </Button>
        </div>
      </div>
      {logoutError ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          خروج از حساب تأیید نشد. اتصال را بررسی کنید و دوباره روی خروج بزنید.
        </p>
      ) : null}
    </section>
  );
}
