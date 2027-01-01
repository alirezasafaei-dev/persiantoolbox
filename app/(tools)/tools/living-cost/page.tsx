import Script from 'next/script';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const LivingCostPage = dynamic(() =>
  import('@/components/features/finance/LivingCost').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/living-cost');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function LivingCostRoute() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="living-cost-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه محاسبه هزینه زندگی',
            description: 'راهنمای گام به گام محاسبه هزینه‌های ماهانه زندگی و بودجه‌بندی',
            step: [
              {
                '@type': 'HowToStep',
                name: 'هزینه‌های ثابت را وارد کنید',
                text: 'یکی از اجاره‌ها و مبلغ قبوض ماهانه را وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'هزینه‌های متغیر را وارد کنید',
                text: 'برای هر هزینهٔ واحد مانند غذا یا بلیت، قیمت و تعداد ماهانه را بنویسید',
              },
              {
                '@type': 'HowToStep',
                name: 'هزینه‌های سالانه را مشخص کنید',
                text: 'هزینهٔ سالانه مانند شهریه را برای کل سال وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'جمع هزینه‌ها را ببینید',
                text: 'میانگین ماهانه و جمع سالانهٔ دسته‌های انتخاب‌شده را بررسی کنید',
              },
            ],
          }),
        }}
      />
      <LivingCostPage />
    </ToolPageShell>
  );
}
