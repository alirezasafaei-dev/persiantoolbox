import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';

export const revalidate = 3600;

const LeaseAgreementForm = dynamic(
  () => import('@/components/features/contract-lease/LeaseAgreementForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'اجاره‌نامه مسکونی | ساخت آنلاین قرارداد اجاره ملک',
  description:
    'ساخت اجاره‌نامه مسکونی حرفه‌ای به صورت آنلاین. قرارداد اجاره استاندارد و جامع با بندهای حقوقی و خروجی PDF و Word. بدون اشتراک ماهانه.',
  path: '/contract-tools/lease-agreement',
  keywords: [
    'اجاره‌نامه',
    'قرارداد اجاره',
    'ساخت اجاره‌نامه',
    'قرارداد اجاره مسکونی',
    'نمونه اجاره‌نامه',
  ],
});

export default async function LeaseAgreementPage() {
  const pack3PricingFaq = await getPack3FaqAnswer(
    ' و نیازی به اشتراک ماهانه ندارد. اجاره‌نامه با ۲ اعتبار خروجی تمیز صادر می‌شود.',
  );

  const faq = [
    {
      question: 'آیا این اجاره‌نامه رسمی است؟',
      answer:
        'این اجاره‌نامه یک پیش‌نویس بر اساس اطلاعات واردشده توسط شماست و جایگزین اجاره‌نامه رسمی بنگاه یا ثبت‌اسناد نیست.',
    },
    {
      question: 'آیا اطلاعات من به سرور ارسال می‌شود؟',
      answer:
        'محتوای قرارداد در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
    },
    {
      question: 'آیا می‌توانم بندهای دلخواه اضافه کنم؟',
      answer:
        'در کادر توضیحات اضافی، توافق‌های خاص را وارد کنید و پیش از امضا متن نهایی را بازبینی کنید.',
    },
    { question: 'هزینه خروجی حرفه‌ای چقدر است؟', answer: pack3PricingFaq },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای قرارداد', url: `${siteUrl}/contract-tools` },
          { name: 'اجاره‌نامه مسکونی', url: `${siteUrl}/contract-tools/lease-agreement` },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <LeaseAgreementForm />
        <PageFaq id="lease-agreement-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
