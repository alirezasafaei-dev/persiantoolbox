import { buildMetadata, siteUrl } from '@/lib/seo';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import Link from 'next/link';
import Card from '@/shared/ui/Card';

export const metadata = buildMetadata({
  title: 'طلای ۱۸ عیار و سکه | وضعیت نرخ بازار ایران',
  description: 'وضعیت دسترسی به نرخ طلای ۱۸ عیار و سکه در ایران و پیوند به برآورد جهانی طلای خالص.',
  path: '/market/gold-prices',
  keywords: ['قیمت طلا', 'طلای ۱۸ عیار', 'قیمت سکه', 'مثقال طلا', 'نرخ طلا'],
});

export default function GoldPricesPage() {
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'بازار', url: `${siteUrl}/market` },
          { name: 'قیمت طلا', url: `${siteUrl}/market/gold-prices` },
        ]}
      />
      <section className="text-center space-y-4">
        <h1 className="text-3xl font-bold text-(--text-primary)">
          طلای ۱۸ عیار و سکه در بازار ایران
        </h1>
        <p className="text-(--text-secondary) max-w-2xl mx-auto">
          طلا و سکهٔ بازار ایران: در دسترس نیست.
        </p>
      </section>

      <Card className="p-6">
        <div className="text-center space-y-4">
          <p className="text-(--text-secondary)">
            برآورد جهانی یک گرم طلای خالص بر مبنای تتر گلد در داشبورد بازار نمایش داده می‌شود.
          </p>
          <Link
            href="/market"
            className="inline-block px-6 py-3 bg-primary text-(--text-inverted) rounded-lg hover:opacity-90 transition-opacity"
          >
            مشاهده داشبورد بازار
          </Link>
        </div>
      </Card>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-(--text-primary)">انواع طلا</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">🥇</div>
            <div className="font-bold text-(--text-primary)">طلای ۱۸ عیار</div>
            <div className="text-sm text-(--text-muted)">پرکاربردترین نوع طلا</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">🪙</div>
            <div className="font-bold text-(--text-primary)">سکه تمام بهار</div>
            <div className="text-sm text-(--text-muted)">سکه رسمی ایران</div>
          </Card>
          <Card className="p-4 text-center">
            <div className="text-2xl mb-2">⚖️</div>
            <div className="font-bold text-(--text-primary)">مثقال طلا</div>
            <div className="text-sm text-(--text-muted)">واحد اندازه‌گیری طلا</div>
          </Card>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-(--text-primary)">ابزارهای مرتبط</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link href="/market" className="block">
            <Card className="p-4 hover:shadow-medium transition-shadow">
              <div className="font-bold text-(--text-primary)">داشبورد بازار</div>
              <div className="text-sm text-(--text-muted)">نرخ‌های مرجع و برآورد جهانی</div>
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
