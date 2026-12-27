import { headers } from 'next/headers';
import { getUserFromRequest } from '@/lib/server/auth';
import { redirect } from 'next/navigation';
import { getStrictResolvedPricing } from '@/lib/server/pricingStorage';
import { purchasePlans } from '@/lib/pricing/purchase';
import PremiumPageClient from './PremiumPageClient';
import { siteUrl, buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'اشتراک پریمیوم - جعبه ابزار فارسی',
  description:
    'با اشتراک پریمیوم PersianToolbox از امکانات حرفه‌ای شامل داشبورد مالی، تولید گزارش و فاکتور استفاده کنید.',
  path: '/premium',
  keywords: ['پریمیوم', 'اشتراک فارسی', 'داشبورد مالی', 'تولید گزارش'],
  robots: { index: false, follow: false },
});

export default async function PremiumPage() {
  const headersList = await headers();
  const request = new Request(`${siteUrl}/premium`, {
    headers: headersList,
  });
  const user = await getUserFromRequest(request);
  if (!user?.id) {
    redirect('/account?redirect=/premium');
  }

  const pricing = await getStrictResolvedPricing().catch(() => null);
  if (!pricing) {
    return <p role="alert">دریافت قیمت‌ها ممکن نیست. کمی بعد دوباره تلاش کنید.</p>;
  }
  return <PremiumPageClient plans={purchasePlans(pricing, 'monthly')} />;
}
