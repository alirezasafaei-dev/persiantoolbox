import { headers } from 'next/headers';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import salaryLaws from '@/data/salary-laws/v1.json';
import OpsPageClient from './OpsPageClient';

export const metadata = {
  title: 'عملیات سرور - پنل مدیریت',
  robots: { index: false, follow: false },
};

export default async function OpsPage() {
  const request = new Request('https://persiantoolbox.ir/admin/ops', { headers: await headers() });
  const admin = await requireAdminFromRequest(request).catch(() => null);
  const dataAge = Date.now() - Date.parse(salaryLaws.updatedAt);
  const stale = !Number.isFinite(dataAge) || dataAge > 90 * 86_400_000;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-(--text-primary)">عملیات سرور</h1>
        <p className="mt-1 text-sm text-(--text-muted)">وضعیت سلامت سیستم و وابستگی‌ها</p>
      </div>
      {admin?.ok && (stale || salaryLaws.review.status === 'partial') ? (
        <section
          aria-labelledby="salary-operations-notice"
          className="rounded-md border border-warning p-4"
        >
          <h2 id="salary-operations-notice" className="font-semibold">
            وضعیت داده‌های محاسبه حقوق
          </h2>
          <p>
            آخرین به‌روزرسانی کل داده:{' '}
            <time dateTime={salaryLaws.updatedAt} dir="ltr">
              {salaryLaws.updatedAt}
            </time>
          </p>
          {stale ? <p>دادهٔ محلی حقوق نیاز به بررسی تازگی دارد.</p> : null}
          <p>
            تاریخ بازبینی بخشی از قواعد:{' '}
            <time dateTime={salaryLaws.review.reviewedAt} dir="ltr">
              {salaryLaws.review.reviewedAt}
            </time>
          </p>
          {salaryLaws.review.status === 'partial' ? (
            <p>بازبینی کامل همهٔ حالت‌های حقوق و دستمزد انجام نشده است.</p>
          ) : null}
        </section>
      ) : null}
      <OpsPageClient />
    </div>
  );
}
