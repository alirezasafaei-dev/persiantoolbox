'use client';

import { useState, useEffect, useRef } from 'react';
import { chooseAnalytics } from '@/shared/consent/analyticsConsent';
import { useAnalyticsChoice } from '@/shared/consent/useAnalyticsChoice';
import Link from 'next/link';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export default function ConsentBanner() {
  const choice = useAnalyticsChoice();
  const [dismissed, setDismissed] = useState(false);
  const showBanner = choice === 'unset' || (choice === 'failed' && !dismissed);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (choice === 'loading') {
      return;
    }
    window.gtag?.('consent', choice === 'unset' ? 'default' : 'update', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: choice === 'granted' ? 'granted' : 'denied',
    });
  }, [choice]);

  useEffect(() => {
    const banner = bannerRef.current;
    if (!showBanner || !banner) {
      return;
    }

    let frame = 0;
    const revealFocusedControl = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const control = document.activeElement;
        if (
          !(control instanceof HTMLElement) ||
          control === document.body ||
          banner.contains(control)
        ) {
          return;
        }

        const { top, bottom } = control.getBoundingClientRect();
        const bannerTop = banner.getBoundingClientRect().top;
        if (top < window.innerHeight && bottom > bannerTop) {
          // A fragment can focus a whole region taller than the viewport.
          // Keep its start below the sticky header, even if its end cannot fit.
          const headerBottom =
            document.querySelector('header[role="banner"]')?.getBoundingClientRect().bottom ?? 0;
          const margin = Number.parseFloat(getComputedStyle(control).scrollMarginTop) || 0;
          const distance = Math.min(
            bottom - bannerTop + 8,
            top - Math.max(headerBottom + 8, margin),
          );
          if (distance > 0) {
            window.scrollBy({ top: distance, behavior: 'instant' });
          }
        }
      });
    };

    document.addEventListener('focusin', revealFocusedControl);
    revealFocusedControl();
    return () => {
      document.removeEventListener('focusin', revealFocusedControl);
      cancelAnimationFrame(frame);
    };
  }, [showBanner]);

  if (!showBanner) {
    return null;
  }

  return (
    <div
      ref={bannerRef}
      role="dialog"
      aria-label="cookie consent"
      className="fixed bottom-0 inset-x-0 z-50 max-h-[85dvh] overflow-y-auto p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:p-4"
    >
      <div className="mx-auto max-w-2xl rounded-lg border border-(--border-light) bg-(--surface-1) p-4 shadow-medium">
        <p className="text-sm font-bold text-(--text-primary)">حریم خصوصی و کوکی‌ها</p>
        <p className="mt-2 text-xs leading-5 text-(--text-muted)">
          بسیاری از ابزارها در مرورگر شما اجرا می‌شوند. برای تحلیل اختیاری بازدیدها اجازه می‌دهید؟
          رد کردن، ورود و ابزارها را محدود نمی‌کند. رضایت تبلیغاتی داده نمی‌شود.
          <Link
            prefetch={false}
            href="/privacy#cookie-settings"
            className="mt-1 block w-fit underline"
          >
            جزئیات و تغییر انتخاب
          </Link>
        </p>
        {choice === 'failed' && (
          <p role="alert" className="mt-2 text-sm text-danger">
            انتخاب ذخیره نشد. تحلیل این صفحه غیرفعال است. حافظه مرورگر را بررسی کنید و دوباره تلاش
            کنید.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => chooseAnalytics(true)}
            aria-label="پذیرش همه کوکی‌ها"
            className="min-h-11 rounded-full bg-primary px-4 py-2 text-xs font-bold text-(--text-inverted) transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface-1)"
          >
            پذیرش همه
          </button>
          <button
            type="button"
            onClick={() => chooseAnalytics(false)}
            aria-label="رد همه کوکی‌ها"
            className="min-h-11 rounded-full border border-(--border-light) bg-(--surface-2) px-4 py-2 text-xs font-semibold text-(--text-secondary) transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface-1)"
          >
            رد همه
          </button>
          {choice === 'failed' && (
            <button
              type="button"
              className="min-h-11 px-2 text-xs underline"
              onClick={() => setDismissed(true)}
            >
              ادامه بدون تحلیل در این صفحه
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
