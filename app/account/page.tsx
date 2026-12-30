import FeatureDisabledPage from '@/components/features/availability/FeatureDisabledPage';
import { readPurchaseContext } from '@/lib/pricing/purchase';
import AccountPage from '@/components/features/monetization/AccountPage';
import { getVapidPublicKey } from '@/lib/server/push';
import { phoneOtpEnabled } from '@/lib/server/transactional-sms';
import SiteShell from '@/components/ui/SiteShell';
import { featurePageMetadata, isFeatureEnabled } from '@/lib/features/availability';

export const metadata = featurePageMetadata('account', {
  title: 'حساب کاربری - جعبه ابزار فارسی',
  description: 'مدیریت حساب کاربری، تنظیمات شخصی و اشتراک‌های شما در جعبه ابزار فارسی.',
  robots: { index: false, follow: false },
});

export default async function AccountRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isFeatureEnabled('account')) {
    return (
      <SiteShell>
        <FeatureDisabledPage feature="account" />
      </SiteShell>
    );
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') {
      params.set(key, value);
    } else {
      for (const entry of value ?? []) {
        params.append(key, entry);
      }
    }
  }
  const context = readPurchaseContext(params);
  const publicKey = getVapidPublicKey();
  const pushEnabled = !!publicKey && publicKey === process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'];
  return (
    <SiteShell>
      <AccountPage
        pushEnabled={pushEnabled}
        phoneEnabled={phoneOtpEnabled()}
        key={JSON.stringify(context)}
        {...context}
      />
    </SiteShell>
  );
}
