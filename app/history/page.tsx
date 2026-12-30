import SiteShell from '@/components/ui/SiteShell';
import { buildMetadata } from '@/lib/seo';
import HistoryContent from './HistoryContent';

export const metadata = buildMetadata({
  title: 'ذخیره‌ها و تاریخچه مرورگر - جعبه ابزار فارسی',
  description: 'مدیریت ذخیره‌های مالی و خلاصه‌های قدیمی ابزارها که در همین مرورگر باقی مانده‌اند.',
  path: '/history',
  robots: { index: false, follow: true },
});

export default function HistoryPage() {
  return (
    <SiteShell containerClassName="py-10">
      <HistoryContent />
    </SiteShell>
  );
}
