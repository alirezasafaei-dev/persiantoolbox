import Script from 'next/script';
import dynamic from 'next/dynamic';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import ToolPageShell from '@/components/ui/ToolPageShell';
import FinancialTransparencyBox from '@/components/finance/FinancialTransparencyBox';

const LeaveCalculator = dynamic(() =>
  import('@/components/features/finance/LeaveCalculator').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/leave-calculator');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function LeaveCalculatorPage() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="leave-calculator-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه محاسبه مرخصی استحقاقی',
            description: 'راهنمای گام به گام محاسبه مرخصی استحقاقی و سالانه بر اساس قانون کار',
            step: [
              {
                '@type': 'HowToStep',
                name: 'تعداد روزهای کارکرد را وارد کنید',
                text: 'تعداد روزهای اشتغال در سال را وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'مرخصی استفاده شده را وارد کنید',
                text: 'تعداد روزهای مرخصی که تاکنون استفاده کرده‌اید را وارد نمایید',
              },
              {
                '@type': 'HowToStep',
                name: 'مزد را مشخص کنید',
                text: 'مزد ماهانه را برای برآورد ارزش مانده وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'نتیجه را مشاهده کنید',
                text: 'روزهای باقی‌مانده مرخصی و معادل مالی آن را ببینید',
              },
            ],
          }),
        }}
      />
      <LeaveCalculator headingLevel={1} />
      <FinancialTransparencyBox
        calculationName="محاسبه‌گر مرخصی"
        formulaSummary="۲۶ روز کاری در سال کامل برای هفته شش‌روزه، به نسبت کارکرد"
        dataSource="قانون کار - ماده ۶۴"
      />
    </ToolPageShell>
  );
}
