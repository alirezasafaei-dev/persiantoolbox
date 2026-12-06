import Script from 'next/script';
import { buildMetadata, siteUrl } from '@/lib/seo';
import MarketDashboard from '@/components/features/market/MarketDashboard';
import SiteShell from '@/components/ui/SiteShell';

export const metadata = buildMetadata({
  title: 'داشبورد بازار - جعبه ابزار فارسی',
  description:
    'نرخ مرجع ارز، برآورد جهانی طلای خالص و دادهٔ ارزهای دیجیتال، همراه با ابزارهای شبیه‌سازی.',
  path: '/market',
  keywords: ['نرخ ارز', 'قیمت طلا', 'بازار مالی', 'ارز دیجیتال', 'نرخ دلار'],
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
            description: 'نرخ مرجع ارز و وضعیت دسترسی به قیمت طلای بازار ایران',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'نرخ ارز',
                url: `${siteUrl}/market/currency-rates`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'قیمت طلا و سکه',
                url: `${siteUrl}/market/gold-prices`,
              },
            ],
          }),
        }}
      />
      <MarketDashboard />
    </SiteShell>
  );
}
