import Script from 'next/script';
import dynamic from 'next/dynamic';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import ToolPageShell from '@/components/ui/ToolPageShell';

const RentVsBuyCalculator = dynamic(() =>
  import('@/components/features/finance/RentVsBuyCalculator').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/rent-vs-buy');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function RentVsBuyRoute() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="rent-vs-buy-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه مقایسه اجاره و خرید مسکن',
            description: 'راهنمای گام به گام مقایسه هزینه اجاره و خرید خانه برای تصمیم‌گیری بهتر',
            step: [
              {
                '@type': 'HowToStep',
                name: 'اطلاعات ملک را وارد کنید',
                text: 'قیمت ملک، پیش‌پرداخت خرید و اجارهٔ ماهانه را وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'شرایط مالی را مشخص کنید',
                text: 'نرخ و مدت وام و درصد افزایش سالانهٔ اجاره را تعیین کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'مدت زمان مقایسه را انتخاب کنید',
                text: 'تعداد سال‌های مورد نظر برای مقایسه را مشخص کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'نتیجه مقایسه را مشاهده کنید',
                text: 'مجموع پرداخت نقدی هر گزینه و ارزش ملک پس از کسر بدهی را با فرض قیمت ثابت بررسی کنید',
              },
            ],
          }),
        }}
      />
      <RentVsBuyCalculator />
    </ToolPageShell>
  );
}
