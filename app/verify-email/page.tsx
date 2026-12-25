import SiteShell from '@/components/ui/SiteShell';
import PasswordRecoveryForm from '@/components/features/monetization/PasswordRecoveryForm';

export const metadata = {
  title: 'تأیید مالکیت ایمیل - جعبه ابزار فارسی',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function VerifyEmailPage() {
  return (
    <SiteShell>
      <PasswordRecoveryForm verify />
    </SiteShell>
  );
}
