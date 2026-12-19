import DeclaredMarket from '@/components/features/market/DeclaredMarket';
import Link from 'next/link';
import Script from 'next/script';
import { buildMetadata, siteUrl } from '@/lib/seo';
import MarketDashboard from '@/components/features/market/MarketDashboard';
import SiteShell from '@/components/ui/SiteShell';

export const metadata = buildMetadata({
  title: 'داشبورد بازار - جعبه ابزار فارسی',
  description: 'نرخ مرجع ارز، برآورد جهانی طلا و ابزارهای شبیه‌سازی و تبدیل ارز.',
  path: '/market',
  keywords: ['نرخ ارز', 'برآورد جهانی طلا', 'بازار مالی', 'ارز دیجیتال', 'نرخ دلار'],
});

export default function MarketPage() {
  return (
    <SiteShell containerClassName="py-10">
      <Script
        id="market-item-list"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'داشبورد نرخ‌های مرجع و ابزارهای بازار',
            description: 'نرخ مرجع ارز و ابزارهای تبدیل ارز',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'نرخ مرجع ارز',
                url: `${siteUrl}/market/currency-rates`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'برآورد جهانی طلا به ریال',
                url: `${siteUrl}/market/gold-prices`,
              },
            ],
          }),
        }}
      />
      <MarketDashboard domestic={<DeclaredMarket />} />
      <p className="mt-6 text-sm leading-7 text-(--text-secondary)">
        برای بررسی واحد پول، زمان به‌روزرسانی و پاسخ سرویس هنگام نبود داده،{' '}
        <Link className="text-primary underline" href="/developers/api/market">
          مستندات API نرخ‌های مرجع
        </Link>{' '}
        را ببینید.
      </p>
    </SiteShell>
  );
}
