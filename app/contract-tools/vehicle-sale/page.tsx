import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';

export const revalidate = 3600;

const VehicleSaleForm = dynamic(
  () => import('@/components/features/contract-vehicle/VehicleSaleForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'مبایعه‌نامه خودرو | ساخت آنلاین قرارداد خرید و فروش خودرو',
  description:
    'ساخت مبایعه‌نامه خودرو حرفه‌ای به صورت آنلاین. مبایعه‌نامه استاندارد و جامع با بندهای حقوقی و خروجی PDF و Word. بدون اشتراک ماهانه.',
  path: '/contract-tools/vehicle-sale',
  keywords: [
    'مبایعه‌نامه خودرو',
    'قرارداد خرید فروش خودرو',
    'قرارداد ماشین',
    'مبایعه‌نامه ماشین',
    'سند خودرو',
  ],
});

export default async function VehicleSalePage() {
  const pack3PricingFaq = await getPack3FaqAnswer(
    ' و نیازی به اشتراک ماهانه ندارد. قراردادهای حقوقی با ۲ اعتبار خروجی تمیز صادر می‌شوند.',
  );

  const faq = [
    {
      question: 'آیا این مبایعه‌نامه رسمی است؟',
      answer:
        'خروجی این ابزار پیش‌نویس توافق خریدار و فروشنده است. این ابزار انتقال مالکیت خودرو را ثبت نمی‌کند.',
    },
    {
      question: 'آیا اطلاعات من به سرور ارسال می‌شود؟',
      answer:
        'محتوای قرارداد در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
    },
    { question: 'هزینه خروجی حرفه‌ای چقدر است؟', answer: pack3PricingFaq },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای قرارداد', url: `${siteUrl}/contract-tools` },
          { name: 'مبایعه‌نامه خودرو', url: `${siteUrl}/contract-tools/vehicle-sale` },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <VehicleSaleForm />
        <PageFaq id="vehicle-sale-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
