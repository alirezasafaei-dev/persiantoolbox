import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';

export const revalidate = 3600;

const PersianWritingStudio = dynamic(
  () => import('@/components/features/persian-writing/PersianWritingStudio'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری ویرایشگر...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'ویرایشگر فارسی پیشرفته | پاک‌سازی و اصلاح متن آنلاین رایگان',
  description:
    'ویرایشگر متن فارسی با اصلاح خودکار حروف عربی، نیم‌فاصله، علائم نگارشی و فاصله‌گذاری. ویرایش متن در مرورگر. بدون اشتراک ماهانه.',
  path: '/writing-tools/persian-writing-studio',
  keywords: [
    'ویرایشگر فارسی',
    'پاک‌سازی متن فارسی',
    'اصلاح نگارش فارسی',
    'نرمال‌سازی متن فارسی',
    'نیم‌فاصله',
    'اصلاح حروف عربی',
    'ویرایش متن آنلاین',
  ],
});

export default function PersianWritingStudioPage() {
  const faq = [
    {
      question: 'آیا متن من به سرور ارسال می‌شود؟',
      answer:
        'ویرایش متن در مرورگر شما انجام می‌شود. برای ورود به حساب، مرورگر با سرور ارتباط می‌گیرد.',
    },
    {
      question: 'ویرایشگر فارسی چه کاری انجام می‌دهد؟',
      answer: 'اصلاح حروف عربی به فارسی، نیم‌فاصله، علائم نگارشی، فاصله‌گذاری و آمار متن.',
    },
    {
      question: 'آیا استفاده از ویرایشگر رایگان است؟',
      answer: 'بله، استفاده پایه رایگان است. برای حالت سخت‌گیرانه به دسترسی حرفه‌ای نیاز دارید.',
    },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای نگارش فارسی', url: `${siteUrl}/writing-tools` },
          {
            name: 'ویرایشگر فارسی پیشرفته',
            url: `${siteUrl}/writing-tools/persian-writing-studio`,
          },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <PersianWritingStudio />
        <PageFaq id="persian-writing-studio-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
