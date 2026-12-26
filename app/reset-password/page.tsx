import SiteShell from '@/components/ui/SiteShell';
import PasswordRecoveryForm from '@/components/features/monetization/PasswordRecoveryForm';

export const metadata = {
  title: 'تعیین رمز عبور جدید - جعبه ابزار فارسی',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function ResetPasswordPage() {
  return (
    <SiteShell>
      <PasswordRecoveryForm reset />
    </SiteShell>
  );
}
