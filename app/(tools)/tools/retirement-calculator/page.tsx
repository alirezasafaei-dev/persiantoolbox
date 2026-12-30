import Script from 'next/script';
import dynamic from 'next/dynamic';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import ToolPageShell from '@/components/ui/ToolPageShell';
import FinancialTransparencyBox from '@/components/finance/FinancialTransparencyBox';

const RetirementCalculator = dynamic(
  () => import('@/components/features/finance/RetirementCalculator').then((m) => m.default),
  {
    loading: () => (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const tool = getToolByPathOrThrow('/tools/retirement-calculator');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function RetirementCalculatorRoute() {
  return (
    <ToolPageShell tool={tool}>
      <h1 className="text-3xl font-bold text-(--text-primary)">محاسبه حقوق بازنشستگی</h1>
      <Script
        id="retirement-calculator-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه محاسبه مستمری بازنشستگی',
            description: tool.description,
            step: tool.content?.steps?.map((text, index) => ({
              '@type': 'HowToStep',
              position: index + 1,
              text,
            })),
          }),
        }}
      />
      <RetirementCalculator showTitle={false} />
      <FinancialTransparencyBox
        calculationName="محاسبه‌گر بازنشستگی"
        formulaSummary="میانگین ماهانه مزد مشمول بیمه در دو سال آخر پرداخت × سنوات پرداخت حق بیمه (تا ۳۵ سال) ÷ ۳۰"
        legalBasis="ماده ۷۷ قانون تأمین اجتماعی و تبصره آن"
        dataSource="سابقه و میانگین اعلام‌شده توسط کاربر"
        disclaimer="خروجی مستمری تنها یک برآورد پایه است. برای احراز شرایط و تعیین مبلغ قابل پرداخت به سازمان تأمین اجتماعی مراجعه کنید."
      />
    </ToolPageShell>
  );
}
