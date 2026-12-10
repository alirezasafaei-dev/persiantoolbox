import { headers } from 'next/headers';
import { getUserFromRequest } from '@/lib/server/auth';
import { query } from '@/lib/server/db';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { siteUrl, buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'پرداخت موفق - جعبه ابزار فارسی',
  description: 'وضعیت ثبت پرداخت و اعمال خرید در حساب خود را بررسی کنید.',
  path: '/payments/success',
  robots: { index: false, follow: false },
});

const paymentIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type Receipt = {
  id: string;
  status: string;
  plan_id: string | null;
  delivered: boolean;
  active: boolean;
};

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ paymentId?: string | string[] }>;
}) {
  const headersList = await headers();
  const request = new Request(`${siteUrl}/payments/success`, {
    headers: headersList,
  });
  const user = await getUserFromRequest(request);
  if (!user?.id) {
    redirect('/account');
  }

  const { paymentId } = await searchParams;
  let receipt: Receipt | undefined;
  if (
    typeof paymentId === 'string' &&
    paymentId.length === 36 &&
    paymentIdPattern.test(paymentId)
  ) {
    try {
      receipt = (
        await query<Receipt>(
          `SELECT p.id, p.status, p.metadata->>'planId' AS plan_id,
                  (s.id IS NOT NULL) AS delivered,
                  COALESCE(s.status = 'active' AND s.expires_at > $3, false) AS active
           FROM payments p
           LEFT JOIN payment_fulfillments f ON f.payment_id = p.id
           LEFT JOIN subscriptions s ON s.id = f.subscription_id AND s.user_id = p.user_id
             AND s.plan_id = p.metadata->>'planId'
           WHERE p.id = $1 AND p.user_id = $2`,
          [paymentId, user.id, Date.now()],
        )
      ).rows[0];
    } catch {
      // An unavailable lookup is displayed as an unverified status.
    }
  }
  const confirmed = receipt?.status === 'completed';
  const delivered = confirmed && receipt?.delivered === true;
  const product =
    receipt?.plan_id === 'pack-3' ? 'بستهٔ خروجی' : receipt?.plan_id ? 'اشتراک' : 'خرید';

  return (
    <SiteShell containerClassName="py-12">
      <div className="mx-auto max-w-lg text-center">
        <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-8 shadow-strong">
          {delivered ? (
            <div className="mb-6">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-success/10">
                <svg
                  className="h-12 w-12 text-success"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>
          ) : null}

          <h1 className="mb-4 text-3xl font-bold text-(--text-primary)">
            {confirmed ? 'پرداخت موفق بود!' : 'وضعیت پرداخت تأیید نشد'}
          </h1>

          <p className="mb-8 text-lg text-(--text-secondary)">
            {delivered
              ? receipt?.active
                ? `${product} در حساب شما فعال است.`
                : `تحویل ${product} ثبت شده است. وضعیت فعلی دسترسی را در حساب بررسی کنید.`
              : confirmed
                ? `پرداخت ثبت شد، اما تحویل ${product} هنوز تأیید نشده است. دوباره پرداخت نکنید.`
                : 'وضعیت خرید را در حساب بررسی کنید. اگر مبلغ کسر شده است، دوباره پرداخت نکنید و از پشتیبانی پیگیری کنید.'}
          </p>

          {receipt ? (
            <div className="mb-8 rounded-lg bg-(--surface-2) p-4">
              <p className="text-sm text-(--text-secondary)">
                شناسه پرداخت: <span className="font-mono font-semibold">{receipt.id}</span>
              </p>
            </div>
          ) : null}

          <div className="space-y-3">
            {delivered ? (
              <Link
                href="/"
                className="block w-full rounded-lg bg-success py-3 px-6 font-semibold text-(--text-inverted) transition hover:opacity-90"
              >
                شروع استفاده
              </Link>
            ) : null}
            <Link
              href="/account"
              className="block w-full rounded-lg border border-(--border-light) bg-(--surface-2) py-3 px-6 font-semibold text-(--text-primary) transition hover:bg-(--surface-3)"
            >
              پیگیری در حساب
            </Link>
          </div>

          <div className="mt-8 border-t border-(--border-light) pt-8">
            <p className="text-sm text-(--text-muted)">
              اگر سوالی دارید، از طریق{' '}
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
