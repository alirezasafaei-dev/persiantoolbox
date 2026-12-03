import Link from 'next/link';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const PersianCalendarPage = dynamic(
  () => import('@/components/features/date-tools/PersianCalendar').then((m) => m.default),
  {
    loading: () => (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const tool = getToolByPathOrThrow('/date-tools/persian-calendar');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function PersianCalendarRoute() {
  return (
    <ToolPageShell tool={tool}>
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای تاریخ', url: `${siteUrl}/date-tools` },
          { name: 'تقویم شمسی' },
        ]}
      />
      <PersianCalendarPage />
      <p className="text-sm leading-7 text-(--text-secondary)">
        برای پیدا کردن معادل یک تاریخ، از ابزار{' '}
        <Link
          href="/date-tools/shamsi-gregorian"
          className="font-semibold text-primary underline underline-offset-4"
        >
          تبدیل تاریخ شمسی و میلادی
        </Link>{' '}
        استفاده کنید.
      </p>
    </ToolPageShell>
  );
}
