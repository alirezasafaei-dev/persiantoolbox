import dynamic from 'next/dynamic';
import Link from 'next/link';
import ToolPageShell from '@/components/ui/ToolPageShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolWithMetadataOverride } from '@/lib/tool-metadata-overrides';

const DateDifferencePage = dynamic(
  () => import('@/components/features/date-tools/DateDifference').then((module) => module.default),
  {
    loading: () => (
      <div className="flex animate-pulse flex-col gap-6">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const baseTool = getToolWithMetadataOverride('/date-tools/date-difference');
const tool = {
  ...baseTool,
  content: {
    intro:
      'دو تاریخ شمسی یا میلادی را وارد کنید تا تعداد دقیق روزهای بین آن‌ها، هفته‌های کامل و روزهای باقی‌مانده را ببینید. معادل ماه و سال تقریبی است.',
    sections: [
      {
        heading: 'تفاوت عدد روز با ماه و سال تقریبی چیست؟',
        paragraphs: [
          'تعداد روز بر اساس فاصله واقعی دو تاریخ محاسبه می‌شود. معادل ماه و سال به دلیل تفاوت طول ماه‌ها و سال‌های کبیسه، برای مقایسه سریع به‌صورت تقریبی نمایش داده می‌شود.',
        ],
      },
    ],
    tips: [
      'ابتدا نوع تقویم شمسی یا میلادی را انتخاب کنید.',
      'برای سابقه کار و قرارداد، تاریخ شروع و پایان ثبت‌شده در سند را وارد کنید.',
      'در محاسبات رسمی، مبنای احتساب روز شروع یا پایان را با قرارداد یا مرجع مربوط تطبیق دهید.',
    ],
    faq: [
      {
        question: 'آیا ابزار از تاریخ شمسی پشتیبانی می‌کند؟',
        answer:
          'بله، می‌توانید تقویم شمسی را انتخاب کنید و هر دو تاریخ را به‌صورت سال، ماه و روز شمسی وارد کنید.',
      },
      {
        question: 'تعداد روز بین دو تاریخ دقیق است؟',
        answer:
          'بله، عدد روز از فاصله واقعی دو تاریخ به دست می‌آید. معادل ماه و سال برای نمایش ساده‌تر تقریبی است.',
      },
      {
        question: 'آیا اطلاعات تاریخ‌ها ذخیره می‌شود؟',
        answer: 'خیر، محاسبه در مرورگر انجام می‌شود و تاریخ‌های واردشده ارسال یا ذخیره نمی‌شوند.',
      },
    ],
  },
};

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function DateDifferenceRoute() {
  return (
    <ToolPageShell tool={tool}>
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای تاریخ', url: `${siteUrl}/date-tools` },
          { name: 'محاسبه فاصله بین دو تاریخ' },
        ]}
      />
      <div className="space-y-8">
        <header className="relative overflow-hidden section-surface p-6 md:p-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
          <div className="relative space-y-4">
            <h1 className="text-3xl font-bold text-(--text-primary) md:text-4xl">
              محاسبه فاصله بین دو تاریخ شمسی و میلادی
            </h1>
            <p className="max-w-3xl text-base leading-relaxed text-(--text-muted) md:text-lg">
              تعداد دقیق روزهای بین دو تاریخ، هفته‌های کامل و روزهای باقی‌مانده را ببینید. معادل ماه
              و سال تقریبی است. همه محاسبات در مرورگر شما انجام می‌شود.
            </p>
            <p className="text-sm leading-7 text-(--text-secondary)">
              از ۱ تا ۱۱ فروردین، فاصلهٔ تقویمی ۱۰ روز است. برای شمارش هر دو روز شروع و پایان، یک
              روز اضافه کنید. در این مثال، حاصل ۱۱ روز است. تعطیلات از فاصلهٔ تقویمی کم نمی‌شوند.
            </p>
            <p className="text-sm leading-7 text-(--text-secondary)">
              برای ثبت مدت پروژه یا سابقهٔ همکاری، نمونه‌های{' '}
              <Link
                href="/blog/calculate-date-difference-for-projects-and-hr"
                className="font-semibold text-primary underline underline-offset-4"
              >
                شمارش روزهای تقویمی و کاری
              </Link>{' '}
              را ببینید.
            </p>
          </div>
        </header>
        <DateDifferencePage />
      </div>
    </ToolPageShell>
  );
}
