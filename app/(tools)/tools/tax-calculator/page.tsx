import Script from 'next/script';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import FinancialTransparencyBox from '@/components/finance/FinancialTransparencyBox';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const TaxCalculatorPage = dynamic(() =>
  import('@/components/features/finance/TaxCalculator').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/tax-calculator');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function TaxCalculatorRoute() {
  return (
    <ToolPageShell tool={tool} showBreadcrumbs={false}>
      <Script
        id="tax-calculator-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه محاسبه مالیات بر درآمد',
            description:
              'راهنمای گام به گام محاسبه مالیات بر درآمد با استفاده از ماشین‌حساب آنلاین',
            step: tool.content?.steps?.map((text, index) => ({
              '@type': 'HowToStep',
              position: index + 1,
              name: text,
              text,
            })),
            tool: {
              '@type': 'HowToTool',
              name: 'ماشین‌حساب مالیات بر درآمد',
              url: `${siteUrl}/tools/tax-calculator`,
            },
          }).replace(/</g, '\\u003c'),
        }}
      />
      <TaxCalculatorPage />
      <FinancialTransparencyBox
        calculationName="محاسبه‌گر مالیات"
        formulaSummary="پلکانی بر اساس قانون مالیات بر درآمد"
        dataSource="جدول الزامات منابع قانون بودجه ۱۴۰۵، ردیف‌های ۱–۱ و ۱–۲"
      />
    </ToolPageShell>
  );
}
