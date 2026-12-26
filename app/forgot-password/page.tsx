import SiteShell from '@/components/ui/SiteShell';
import PasswordRecoveryForm from '@/components/features/monetization/PasswordRecoveryForm';

export const metadata = {
  title: 'بازیابی رمز عبور - جعبه ابزار فارسی',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function ForgotPasswordPage() {
  return (
    <SiteShell>
      <PasswordRecoveryForm />
    </SiteShell>
  );
}
