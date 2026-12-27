import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getUserFromRequest } from '@/lib/server/auth';
import { getActiveSubscription } from '@/lib/subscriptions/subscription-manager';
import { getDailyUsage, FREE_DAILY_TOOL_LIMIT } from '@/lib/server/entitlements';
import { getStrictResolvedPricing } from '@/lib/server/pricingStorage';
import { planTitle } from '@/lib/pricing/purchase';
import { siteUrl, buildMetadata } from '@/lib/seo';
import SubscriptionPageClient from '@/components/features/subscription/SubscriptionPageClient';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import SiteShell from '@/components/ui/SiteShell';

export const metadata = buildMetadata({
  title: 'مدیریت اشتراک - جعبه ابزار فارسی',
  description: 'وضعیت اشتراک، مصرف روزانه و گزینه‌های ارتقای خود را مشاهده کنید.',
  path: '/subscription',
  keywords: ['اشتراک', 'مدیریت اشتراک', 'پریمیوم', 'محدودیت استفاده'],
  robots: { index: false, follow: false },
});

export default async function SubscriptionPage() {
  const headersList = await headers();
  const request = new Request(`${siteUrl}/subscription`, {
    headers: headersList,
  });
  const user = await getUserFromRequest(request);

  if (!user?.id) {
    redirect('/account?redirect=/subscription');
  }

  const [subscription, usage, pricing] = await Promise.all([
    getActiveSubscription(user.id),
    getDailyUsage(user.id),
    getStrictResolvedPricing().catch(() => null),
  ]);

  const planInfo = (() => {
    if (!subscription) {
      return null;
    }
    const plan = pricing?.plans.find((p) => p.id === subscription.planId);
    return {
      id: subscription.planId,
      title: planTitle(pricing, subscription.planId),
      tier: plan?.tier ?? 'basic',
      expiresAt: subscription.endDate,
      startedAt: subscription.startDate,
    };
  })();

  return (
    <>
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'مدیریت اشتراک', url: `${siteUrl}/subscription` },
        ]}
      />
      <SiteShell>
        <SubscriptionPageClient
          pricing={pricing}
          subscription={planInfo}
          usage={{
            used: usage.used,
            limit: usage.limit,
            isPremium: usage.isPremium,
            freeDailyLimit: FREE_DAILY_TOOL_LIMIT,
          }}
        />
      </SiteShell>
    </>
  );
}
