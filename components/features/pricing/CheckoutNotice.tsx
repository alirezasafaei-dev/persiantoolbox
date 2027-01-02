import Link from 'next/link';
import { watchPurchaseTab } from '@/shared/hooks/useSubscriptionStatus';
import type { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';

// Zarinpal requires the originating merchant domain. Preserve only the
// origin (not the document path, query, or user data) on its HTTPS StartPay URL.
function isZarinpalStartPay(href: string): boolean {
  try {
    const url = new URL(href);
    return (
      ['https://payment.zarinpal.com', 'https://sandbox.zarinpal.com'].includes(url.origin) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/pg\/StartPay\/[a-zA-Z0-9]{8,64}$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export default function CheckoutNotice({
  notice,
  onRefresh,
}: {
  onRefresh?: () => void;
  notice: ReturnType<typeof usePlanCheckout>['notice'];
}) {
  if (!notice) {
    return null;
  }
  if (notice.action === 'continue') {
    const trustedGateway = isZarinpalStartPay(notice.href);
    return (
      <a
        href={notice.href}
        onClick={watchPurchaseTab}
        target="_blank"
        rel={trustedGateway ? 'noopener' : 'noopener noreferrer'}
        referrerPolicy={trustedGateway ? 'origin' : 'no-referrer'}
        className="block rounded-lg bg-primary p-3 text-center font-semibold text-(--text-inverted)"
      >
        {notice.message}
      </a>
    );
  }
  return (
    <div className="space-y-2 text-sm">
      <p role="alert" className="text-danger">
        {notice.message}
      </p>
      {notice.action === 'account' && (
        <Link
          href="/account"
          className="block text-primary underline"
          {...(onRefresh
            ? { target: '_blank', rel: 'noopener noreferrer', onClick: watchPurchaseTab }
            : {})}
        >
          پیگیری پرداخت در حساب کاربری
        </Link>
      )}
      {notice.action === 'refresh' && (
        <button
          type="button"
          className="min-h-11 text-primary underline"
          onClick={onRefresh ?? (() => window.location.reload())}
        >
          به‌روزرسانی قیمت‌ها
        </button>
      )}
    </div>
  );
}
