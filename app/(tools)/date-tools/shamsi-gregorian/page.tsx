import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const DateConverterPage = dynamic(
  () => import('@/components/features/date-tools/DateConverter').then((m) => m.default),
  {
    loading: () => (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const tool = {
  ...getToolByPathOrThrow('/date-tools/shamsi-gregorian'),
  content: {
    intro: 'تاریخ شمسی را به میلادی یا تاریخ میلادی را به شمسی تبدیل کنید.',
    sections: [
      {
        heading: 'نمونه تبدیل تاریخ',
        paragraphs: ['۱ فروردین ۱۴۰۳ برابر با ۲۰ مارس ۲۰۲۴ است.'],
      },
    ],
    steps: [
      'جهت تبدیل «شمسی به میلادی» یا «میلادی به شمسی» را انتخاب کنید.',
      'سال، ماه و روز را در سه کادر وارد کنید. شماره ماه را از ۱ تا ۱۲ بنویسید.',
      'معادل تاریخ بلافاصله نمایش داده می‌شود. برای برداشتن خروجی عددی، دکمهٔ «کپی» را بزنید.',
    ],
  },
};

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function DateConverterRoute() {
  return (
    <ToolPageShell tool={tool}>
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای تاریخ', url: `${siteUrl}/date-tools` },
          { name: 'تبدیل تاریخ شمسی به میلادی' },
        ]}
      />
      <DateConverterPage />
    </ToolPageShell>
  );
}
