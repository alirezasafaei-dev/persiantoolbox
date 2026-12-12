'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { SUBSCRIPTION_PLANS } from '@/lib/subscriptionPlans';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingUses: number;
  resetTime: string;
}

export default function UpgradeModal({
  isOpen,
  onClose,
  remainingUses,
  resetTime,
}: UpgradeModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [paymentFollowup, setPaymentFollowup] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const basicPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'basic');
  const proPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'pro');
  const hasRemainingUses = remainingUses > 0;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) {
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) {
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      closeButtonRef.current?.focus();
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleKeyDown]);

  const handleUpgrade = async (planId: string) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/subscription/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const data = await response.json();
      if (data.ok && data.payUrl) {
        window.location.href = data.payUrl;
      } else if (
        data.code === 'PAYMENT_FOLLOWUP_REQUIRED' ||
        data.code === 'PAYMENT_STATUS_UNAVAILABLE'
      ) {
        setPaymentFollowup(data.errors?.[0] || 'وضعیت پرداخت را در حساب پیگیری کنید.');
      }
    } catch {
      // Checkout errors are surfaced by staying on the modal and allowing a retry.
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  const resetDisplay = resetTime === 'فردا' ? 'فردا' : resetTime;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(0,0,0/0.5)] p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="ارتقای حساب"
        className="w-full max-w-md rounded-lg border border-(--border-light) bg-(--surface-1) p-8 shadow-strong"
        dir="rtl"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="text-2xl font-bold text-(--text-primary)">به محدودیت استفاده رسیدید</h2>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="بستن"
            className="text-(--text-muted) transition hover:text-(--text-primary) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="mb-6 rounded-lg bg-primary/10 p-4">
          <p className="text-sm text-primary">
            {hasRemainingUses ? (
              <>
                امروز <span className="font-bold">{remainingUses}</span> استفاده رایگان دیگر دارید.
              </>
            ) : (
              'سقف استفاده رایگان امروز تمام شده است.'
            )}
          </p>
          <p className="mt-2 text-xs text-(--text-muted)">
            محدودیت {resetDisplay} بازنشانی می‌شود.
          </p>
        </div>

        <div className="mb-6 space-y-3">
          {basicPlan ? (
            <button
              type="button"
              onClick={() => handleUpgrade(basicPlan.id)}
              disabled={isLoading || Boolean(paymentFollowup)}
              className="w-full rounded-lg bg-primary py-3 px-6 font-semibold text-(--text-inverted) transition hover:bg-(--color-primary-hover) disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {isLoading
                ? 'در حال پردازش...'
                : `ارتقا به پایه (${basicPlan.price.toLocaleString('fa-IR')} تومان/ماه)`}
            </button>
          ) : null}
          {proPlan ? (
            <button
              type="button"
              onClick={() => handleUpgrade(proPlan.id)}
              disabled={isLoading || Boolean(paymentFollowup)}
              className="w-full rounded-lg border border-(--border-light) bg-(--surface-2) py-3 px-6 font-semibold text-(--text-primary) transition hover:bg-(--surface-3) disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {isLoading
                ? 'در حال پردازش...'
                : `ارتقا به حرفه‌ای (${proPlan.price.toLocaleString('fa-IR')} تومان/ماه)`}
            </button>
          ) : null}
        </div>

        {paymentFollowup ? (
          <div className="mb-4 space-y-2 text-sm">
            <p role="alert" className="text-danger">
              {paymentFollowup}
            </p>
            <Link href="/account" className="text-primary underline">
              پیگیری پرداخت در حساب کاربری
            </Link>
          </div>
        ) : null}

        <div className="text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-(--text-muted) transition hover:text-(--text-primary) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            بعداً
          </button>
        </div>

        <div className="mt-6 border-t border-(--border-light) pt-6">
          <p className="text-center text-sm text-(--text-muted)">با ارتقا:</p>
          <ul className="mt-2 space-y-1 text-right text-sm text-(--text-secondary)">
            <li>✓ استفاده نامحدود از همه ابزارها</li>
            <li>✓ بدون تبلیغات</li>
            <li>✓ خروجی حرفه‌ای بدون واترمارک</li>
            <li>✓ پردازش چند فایل همزمان در ابزارهای پشتیبانی‌شده</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
