import Script from 'next/script';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';

const CurrencyConverterPage = dynamic(
  () => import('@/components/features/finance/currency-converter').then((m) => m.default),
  {
    loading: () => (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const tool = getToolByPathOrThrow('/tools/currency-converter');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function CurrencyConverterRoute() {
  return (
    <ToolPageShell tool={tool}>
      <h1 className="text-3xl font-bold text-(--text-primary)">مبدل ارز</h1>
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای مالی', url: `${siteUrl}/tools` },
          { name: 'مبدل ارز' },
        ]}
      />
      <Script
        id="currency-converter-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه تبدیل نرخ ارز با ماشین‌حساب ارز',
            description: 'راهنمای تبدیل ارز با نرخ مرجع یا نرخ دستی',
            step: [
              {
                '@type': 'HowToStep',
                name: 'ارز مبدأ و مقصد را انتخاب کنید',
                text: 'ارز مبدأ و ارز مقصد را انتخاب کنید. IRR در هر دو فهرست به معنی ریال ایران است.',
              },
              {
                '@type': 'HowToStep',
                name: 'مبلغ مورد نظر را وارد کنید',
                text: 'مبلغی که می‌خواهید تبدیل کنید را در کادر ورودی تایپ کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'نرخ تبدیل و نتیجه را مشاهده کنید',
                text: 'دکمهٔ دریافت نرخ مرجع را بزنید یا نرخ دستی وارد کنید. نتیجه با واحد ارز مقصد نمایش داده می‌شود.',
              },
            ],
          }),
        }}
      />
      <CurrencyConverterPage showTitle={false} />
    </ToolPageShell>
  );
}
