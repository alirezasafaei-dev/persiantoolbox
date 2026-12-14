import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';

export const revalidate = 3600;

const EmploymentContractForm = dynamic(
  () => import('@/components/features/business-employment/EmploymentContractForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'قرارداد کار حرفه‌ای | ساخت آنلاین قرارداد اشتغال به کار',
  description:
    'ساخت قرارداد کار حرفه‌ای مطابق قانون کار جمهوری اسلامی ایران. قرارداد کار استاندارد و جامع با بندهای حقوقی و خروجی PDF و Word. بدون اشتراک ماهانه.',
  path: '/career-tools/employment-contract',
  keywords: [
    'قرارداد کار',
    'نمونه قرارداد کار',
    'ساخت قرارداد کار',
    'قرارداد اشتغال به کار',
    'قرارداد کار PDF',
  ],
});

export default async function EmploymentContractPage() {
  const pack3PricingFaq = await getPack3FaqAnswer(
    ' و نیازی به اشتراک ماهانه ندارد. قراردادهای حقوقی با ۲ اعتبار خروجی تمیز صادر می‌شوند.',
  );

  const faq = [
    {
      question: 'آیا این قرارداد کار رسمی است؟',
      answer:
        'ابزار با اطلاعات شما پیش‌نویس قرارداد کار می‌سازد و آن را در سامانه‌های رسمی ثبت نمی‌کند.',
    },
    {
      question: 'آیا اطلاعات من به سرور ارسال می‌شود؟',
      answer:
        'محتوای قرارداد در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
    },
    {
      question: 'چه نوع قراردادهایی می‌توانم بسازم؟',
      answer:
        'می‌توانید قراردادهای دائم، مدت معین، پاره وقت و آزمایشی را با بندهای استاندارد و حرفه‌ای بسازید.',
    },
    { question: 'هزینه خروجی حرفه‌ای چقدر است؟', answer: pack3PricingFaq },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای شغلی', url: `${siteUrl}/career-tools` },
          { name: 'قرارداد کار', url: `${siteUrl}/career-tools/employment-contract` },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <EmploymentContractForm />
        <PageFaq id="employment-contract-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
