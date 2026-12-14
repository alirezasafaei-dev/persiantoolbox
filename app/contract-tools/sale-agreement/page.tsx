import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';

export const revalidate = 3600;

const SaleAgreementForm = dynamic(
  () => import('@/components/features/contract-sale/SaleAgreementForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'مبایعه‌نامه ملک | ساخت آنلاین مبایعه‌نامه خرید و فروش ملک',
  description:
    'ساخت مبایعه‌نامه ملک حرفه‌ای به صورت آنلاین. مبایعه‌نامه استاندارد، جامع و آپارتمان با بندهای حقوقی و خروجی PDF و Word. بدون اشتراک ماهانه.',
  path: '/contract-tools/sale-agreement',
  keywords: [
    'مبایعه‌نامه',
    'مبایعه‌نامه ملک',
    'ساخت مبایعه‌نامه',
    'قرارداد خرید و فروش ملک',
    'نمونه مبایعه‌نامه',
  ],
});

export default async function SaleAgreementPage() {
  const pack3PricingFaq = await getPack3FaqAnswer(
    ' و نیازی به اشتراک ماهانه ندارد. مبایعه‌نامه با ۲ اعتبار خروجی تمیز صادر می‌شود.',
  );

  const faq = [
    {
      question: 'آیا این مبایعه‌نامه رسمی است؟',
      answer:
        'این ابزار پیش‌نویس مبایعه‌نامه را با اطلاعات شما تهیه می‌کند و انتقال مالکیت را ثبت نمی‌کند.',
    },
    {
      question: 'آیا اطلاعات من به سرور ارسال می‌شود؟',
      answer:
        'محتوای قرارداد در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
    },
    {
      question: 'بندهای حقوقی مبایعه‌نامه بر چه اساسی است؟',
      answer:
        'متن اولیه از بندهای نمونه و مشخصات معامله تشکیل می‌شود. پیش از امضا، انطباق بندها با شرایط معامله را با مشاور حقوقی بررسی کنید.',
    },
    { question: 'هزینه خروجی حرفه‌ای چقدر است؟', answer: pack3PricingFaq },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای قرارداد', url: `${siteUrl}/contract-tools` },
          { name: 'مبایعه‌نامه ملک', url: `${siteUrl}/contract-tools/sale-agreement` },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <SaleAgreementForm />
        <PageFaq id="sale-agreement-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
