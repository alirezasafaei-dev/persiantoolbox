import PricingContent from '@/components/features/pricing/PricingContent';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getStrictResolvedPricing } from '@/lib/server/pricingStorage';
import { formatPack3Snippet } from '@/lib/pricing/pricingConfig';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const pricing = await getStrictResolvedPricing().catch(() => null);
  return buildMetadata({
    title: 'قیمت‌گذاری و خرید خروجی حرفه‌ای — جعبه ابزار فارسی',
    description: pricing?.plans.some((plan) => plan.id === 'pack-3' && plan.price > 0)
      ? `خرید ${formatPack3Snippet(pricing.pack3PriceFormatted)} یا اشتراک ماهانه و سالانه. پرداخت امن زرین‌پال. خروجی بدون واترمارک برای فاکتور، رزومه و قرارداد.`
      : 'قیمت اشتراک ماهانه و سالانه و شرایط خروجی حرفه‌ای.',
    path: '/pricing',
    keywords: [
      'قیمت اشتراک',
      'خرید خروجی حرفه‌ای',
      'بسته ۳ اعتباری',
      'پلن رایگان',
      'پرداخت زرین‌پال',
      'ابزار آنلاین فارسی',
    ],
  });
}

export default async function PricingRoute() {
  const pricing = await getStrictResolvedPricing().catch(() => null);

  if (!pricing) {
    return (
      <SiteShell containerClassName="py-10">
        <h1>قیمت‌گذاری</h1>
        <p role="alert">دریافت قیمت‌ها ممکن نیست. کمی بعد دوباره تلاش کنید.</p>
      </SiteShell>
    );
  }
  const pricingFaqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'آیا استفاده از ابزارهای پایه واقعاً رایگان است؟',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'بله، تمام ابزارهای پایه برای همیشه رایگان هستند و بدون ثبت‌نام قابل استفاده‌اند.',
        },
      },
      ...(pricing.plans.some((plan) => plan.id === 'pack-3' && plan.price > 0)
        ? [
            {
              '@type': 'Question',
              name: 'آیا بدون اشتراک هم می‌توانم خروجی حرفه‌ای بگیرم؟',
              acceptedAnswer: {
                '@type': 'Answer',
                text: `بله، بسته ۳ اعتباری ${pricing.pack3PriceFormatted} تومان است و نیازی به اشتراک ماهانه ندارد. خروجی بدون واترمارک فاکتور، رزومه یا گواهی ۱ اعتبار و هر قرارداد ۲ اعتبار مصرف می‌کند.`,
              },
            },
          ]
        : []),
      {
        '@type': 'Question',
        name: 'پرداخت از چه درگاهی انجام می‌شود؟',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'پرداخت از درگاه امن زرین‌پال انجام می‌شود. اطلاعات کارت بانکی در سرور ما ذخیره نمی‌شود.',
        },
      },
    ],
  };

  return (
    <SiteShell containerClassName="py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingFaqSchema) }}
      />
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'قیمت‌گذاری', url: `${siteUrl}/pricing` },
        ]}
      />
      <PricingContent initialPricing={pricing} />
    </SiteShell>
  );
}
