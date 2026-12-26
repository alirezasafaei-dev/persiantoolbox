import FeatureDisabledPage from '@/components/features/availability/FeatureDisabledPage';
import AccountPage from '@/components/features/monetization/AccountPage';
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
  searchParams: Promise<{ from?: string | string[]; billing?: string | string[] }>;
}) {
  if (!isFeatureEnabled('account')) {
    return (
      <SiteShell>
        <FeatureDisabledPage feature="account" />
      </SiteShell>
    );
  }

  const { from, billing } = await searchParams;
  return (
    <SiteShell>
      <AccountPage
        phoneEnabled={phoneOtpEnabled()}
        fromPricing={from === 'pricing'}
        yearlyPricing={from === 'pricing' && billing === 'yearly'}
      />
    </SiteShell>
  );
}
