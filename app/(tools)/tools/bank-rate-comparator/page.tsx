import Script from 'next/script';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const BankRateComparatorPage = dynamic(() =>
  import('@/components/features/finance/BankRateComparator').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/bank-rate-comparator');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function BankRateComparatorRoute() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="bank-rate-comparator-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه مقایسه نرخ سود بانکی',
            description: 'راهنمای گام به گام مقایسه نرخ سود سپرده‌های بانکی مختلف',
            step: [
              {
                '@type': 'HowToStep',
                name: 'مبلغ سپرده را وارد کنید',
                text: 'مبلغی که قصد دارید در بانک سپرده‌گذاری کنید را وارد نمایید',
              },
              {
                '@type': 'HowToStep',
                name: 'دوره سپرده‌گذاری را انتخاب کنید',
                text: 'مدت زمان سپرده‌گذاری (کوتاه‌مدت، میان‌مدت یا بلندمدت) را مشخص کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'نرخ‌های پیشنهادی را وارد کنید',
                text: 'برای هر بانک نرخ سالانهٔ پیشنهاد همان دوره را وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'پیشنهادها را مقایسه کنید',
                text: 'سود سادهٔ سالانه و میانگین ماهانه را با توجه به شرایط هر پیشنهاد بررسی کنید',
              },
            ],
          }),
        }}
      />
      <BankRateComparatorPage />
    </ToolPageShell>
  );
}
