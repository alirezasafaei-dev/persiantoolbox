import DeclaredMarket from '@/components/features/market/DeclaredMarket';
import { buildMetadata, siteUrl } from '@/lib/seo';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import Link from 'next/link';
import Card from '@/shared/ui/Card';

export const metadata = buildMetadata({
  title: 'برآورد جهانی طلا به ریال و راهنمای طلای ۱۸ عیار ایران',
  description:
    'روش برآورد جهانی ارزش هر گرم طلا با Tether Gold و نرخ مرجع ارز، تفاوت آن با مظنهٔ طلای ۱۸ عیار ایران و پیوند تابلوی بازار.',
  path: '/market/gold-prices',
  keywords: ['برآورد جهانی طلا', 'طلای ۱۸ عیار', 'نرخ مرجع ارز'],
});

export default function GoldPricesPage() {
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'بازار', url: `${siteUrl}/market` },
          { name: 'برآورد جهانی طلا', url: `${siteUrl}/market/gold-prices` },
        ]}
      />
      <section className="text-center space-y-4">
        <h1 className="text-3xl font-bold text-(--text-primary)">برآورد جهانی طلا به ریال</h1>
        <p className="text-(--text-secondary) max-w-2xl mx-auto">
          در داشبورد، قیمت دلاری هر اونس تروا از Tether Gold در CoinGecko بر ۳۱٫۱۰۳۵ تقسیم می‌شود.
          حاصل با نرخ مرجع دلار از ExchangeRate-API به ریال برای هر گرم تبدیل می‌شود.
        </p>
        <p className="text-(--text-secondary) max-w-2xl mx-auto">
          طلای ۱۸ عیار ایران خلوص ۷۵۰ در هزار دارد و مظنهٔ داخلی آن جداگانه تعیین می‌شود. زمان
          دریافت داده در داشبورد، زمان ثبت معامله در ایران را نشان نمی‌دهد.
        </p>
      </section>
      <DeclaredMarket />
      <Card className="p-6 text-center space-y-3">
        <p>برای دیدن برآورد، در داشبورد «دریافت نرخ‌های مرجع» را انتخاب کنید.</p>
        <Link
          href="/market#global-gold"
          className="inline-block px-4 py-3 bg-primary text-(--text-inverted) rounded-lg"
        >
          مشاهدهٔ برآورد جهانی طلا
        </Link>
      </Card>
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-(--text-primary)">ابزارهای مرتبط</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link href="/market" className="block">
            <Card className="p-4 hover:shadow-medium transition-shadow">
              <div className="font-bold text-(--text-primary)">داشبورد بازار</div>
              <div className="text-sm text-(--text-muted)">نرخ مرجع ارز و محاسبه با نرخ دستی</div>
            </Card>
          </Link>
          <Link href="/tools/investment-calculator" className="block">
            <Card className="p-4 hover:shadow-medium transition-shadow">
              <div className="font-bold text-(--text-primary)">ماشین‌حساب سرمایه‌گذاری</div>
              <div className="text-sm text-(--text-muted)">محاسبه بازده سرمایه‌گذاری</div>
            </Card>
          </Link>
        </div>
      </section>
    </div>
  );
}
