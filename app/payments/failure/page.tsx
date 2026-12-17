import { headers } from 'next/headers';
import { getUserFromRequest } from '@/lib/server/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { siteUrl, buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'پیگیری وضعیت پرداخت - جعبه ابزار فارسی',
  description: 'وضعیت پرداخت را در حساب خود بررسی کنید یا از پشتیبانی پیگیری کنید.',
  path: '/payments/failure',
  robots: { index: false, follow: false },
});

const returnMessages = new Set([
  'پرداخت لغو شد',
  'پرداخت یافت نشد',
  'پرداخت موردنظر پیدا نشد.',
  'پرداخت هنوز در انتظار تأیید است.',
  'پرداخت برای بررسی امن ثبت شد.',
  'تأیید پرداخت ناموفق',
  'تأیید پرداخت ناموفق بود.',
]);

export default async function PaymentFailurePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const headersList = await headers();
  const request = new Request(`${siteUrl}/payments/failure`, {
    headers: headersList,
  });
  const user = await getUserFromRequest(request);
  if (!user?.id) {
    redirect('/account');
  }

  const { error } = await searchParams;
  const errorMessage =
    typeof error === 'string' && returnMessages.has(error)
      ? error
      : 'نتیجهٔ این پرداخت قابل تأیید نیست.';

  return (
    <SiteShell containerClassName="py-12">
      <div className="mx-auto max-w-lg text-center">
        <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-8 shadow-strong">
          <div className="mb-6">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-danger/10">
              <svg
                className="h-12 w-12 text-danger"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
          </div>

          <h1 className="mb-4 text-3xl font-bold text-(--text-primary)">وضعیت پرداخت تأیید نشد</h1>

          <p className="mb-8 text-lg text-(--text-secondary)">{errorMessage}</p>

          <p className="mb-8 text-sm text-(--text-secondary)">
            اگر مبلغ از حساب بانکی شما کسر شده است، دوباره پرداخت نکنید و وضعیت خرید را پیگیری کنید.
          </p>

          <div className="space-y-3">
            <Link
              href="/account"
              className="block w-full rounded-lg bg-danger py-3 px-6 font-semibold text-(--text-inverted) transition hover:opacity-90"
            >
              پیگیری در حساب
            </Link>
            <Link
              href="/"
              className="block w-full rounded-lg border border-(--border-light) bg-(--surface-2) py-3 px-6 font-semibold text-(--text-primary) transition hover:bg-(--surface-3)"
            >
              بازگشت به صفحه اصلی
            </Link>
          </div>

          <div className="mt-8 border-t border-(--border-light) pt-8">
            <p className="text-sm text-(--text-muted)">
              اگر مشکل ادامه داشت، از طریق{' '}
              <Link href="/support" className="text-primary hover:underline">
                صفحه پشتیبانی
              </Link>{' '}
              با ما در ارتباط باشید.
            </p>
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
