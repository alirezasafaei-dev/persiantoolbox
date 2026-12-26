import Link from 'next/link';
import Script from 'next/script';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { DISCLAIMER } from '@/lib/contract-tools/types';

export const metadata = buildMetadata({
  title: 'ابزارهای قرارداد — نمونه قرارداد آنلاین فارسی',
  description:
    'ابزار تولید پیش‌نویس قرارداد قابل ویرایش: اجاره مسکونی، مبایعه ملک، پیمانکاری، قرارداد سالن زیبایی و مبایعه خودرو. بدون نیاز به ثبت‌نام.',
  path: '/contract-tools',
  keywords: [
    'نمونه قرارداد',
    'قرارداد اجاره',
    'مبایعه‌نامه',
    'قرارداد کار',
    'قرارداد سالن زیبایی',
    'مبایعه‌نامه خودرو',
  ],
});

const templates = [
  {
    id: 'rental-lease',
    title: 'اجاره‌نامه مسکونی مرحله‌ای',
    description: 'راهنمای گام‌به‌گام با مبلغ به تومان و پیش‌نویس رایگان PDF و متن با واترمارک',
    icon: '🗂️',
    path: '/contract-tools/rental-lease',
  },
  {
    id: 'lease-agreement',
    title: 'اجاره‌نامه مسکونی فرم سریع',
    description: 'ورود یک‌جای اطلاعات با مبلغ به ریال و پیش‌نویس رایگان HTML و چاپ با واترمارک',
    icon: '🏠',
    path: '/contract-tools/lease-agreement',
  },
  {
    id: 'sale-agreement',
    title: 'مبایعه‌نامه ملک',
    description: 'پیش‌نویس مبایعه‌نامه خرید و فروش ملک با بندهای حقوقی استاندارد',
    icon: '🏢',
    path: '/contract-tools/sale-agreement',
  },
  {
    id: 'construction-contractor',
    title: 'قرارداد پیمانکاری',
    description: 'قرارداد مرحله‌ای با مبلغ به تومان و پیش‌نویس رایگان PDF و متن با واترمارک',
    icon: '🏗️',
    path: '/contract-tools/construction-contractor',
  },
  {
    id: 'salon-contract',
    title: 'قرارداد سالن زیبایی',
    description: 'پیش‌نویس قرارداد خدمات زیبایی بین مالک سالن و متخصص (ناخن‌کار، شنیون‌کار و...)',
    icon: '💇',
    path: '/contract-tools/salon-contract',
  },
  {
    id: 'vehicle-sale',
    title: 'مبایعه‌نامه خودرو',
    description: 'پیش‌نویس مبایعه‌نامه خرید و فروش خودرو با مشخصات کامل خودرو',
    icon: '🚗',
    path: '/contract-tools/vehicle-sale',
  },
];

export default function ContractToolsPage() {
  return (
    <SiteShell containerClassName="py-10">
      <Script
        id="contract-tools-breadcrumb"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl },
              { '@type': 'ListItem', position: 2, name: 'ابزارهای قرارداد' },
            ],
          }),
        }}
      />
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای قرارداد', url: `${siteUrl}/contract-tools` },
        ]}
      />
      <div className="max-w-4xl mx-auto space-y-10">
        <section className="text-center space-y-3">
          <h1 className="text-3xl md:text-4xl font-black text-(--text-primary)">
            ابزارهای قرارداد
          </h1>
          <p className="mx-auto max-w-2xl text-(--text-secondary) text-sm leading-7">
            ابزار تولید پیش‌نویس قرارداد قابل ویرایش بر اساس اطلاعات واردشده توسط کاربر. این ابزار
            جایگزین مشاوره حقوقی، وکالت یا ثبت رسمی نیست.
          </p>
          <p className="text-sm text-(--text-secondary)">
            هزینه دریافت PDF یا Word بدون واترمارک برای هر قرارداد ۲ اعتبار است.
          </p>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          {templates.map((t) => (
            <Link
              key={t.id}
              href={t.path}
              className="block rounded-lg border border-(--border-light) bg-(--surface-1) p-6 hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.03)] transition-all"
            >
              <div className="text-3xl mb-3">{t.icon}</div>
              <h2 className="text-lg font-bold text-(--text-primary)">{t.title}</h2>
              <p className="text-xs text-(--text-muted) mt-2 leading-5">{t.description}</p>
            </Link>
          ))}
        </div>

        <section className="rounded-lg border border-[rgb(var(--color-info-rgb)/0.3)] bg-[rgb(var(--color-info-rgb)/0.08)] p-6 space-y-4">
          <h2 className="text-base font-bold text-info">سؤالات متداول</h2>
          <div className="space-y-3">
            {[
              {
                q: 'آیا این ابزار جایگزین وکیل است؟',
                a: 'خیر. این ابزار صرفاً پیش‌نویس قرارداد تولید می‌کند و جایگزین مشاوره حقوقی نیست.',
              },
              {
                q: 'آیا قرارداد تولیدشده تضمین حقوقی دارد؟',
                a: 'خیر. مسئولیت صحت اطلاعات، بررسی نهایی و آثار حقوقی بر عهده کاربران است.',
              },
              {
                q: 'آیا می‌توانم فایل را ویرایش کنم؟',
                a: 'بله. خروجی قابل ویرایش است. در نسخه حرفه‌ای، خروجی Word هم ارائه می‌شود.',
              },
              {
                q: 'آیا مسئولیت اطلاعات با من است؟',
                a: 'بله. شما مسئول صحت اطلاعات واردشده هستید.',
              },
              {
                q: 'آیا خروجی Word/PDF دارد؟',
                a: 'پیش‌نویس‌های رایگان واترمارک دارند. در ابزارهای مرحله‌ای، متن و PDF رایگان است. در فرم‌های مستقل، HTML و چاپ رایگان است. دریافت فایل تمیز PDF یا Word برای هر قرارداد ۲ اعتبار نیاز دارد.',
              },
            ].map((item) => (
              <div
                key={item.q}
                className="rounded-md border border-(--border-light) bg-(--surface-1) p-4"
              >
                <div className="text-sm font-bold text-(--text-primary)">{item.q}</div>
                <div className="text-xs text-(--text-muted) mt-1 leading-5">{item.a}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="text-center p-5 rounded-lg border border-(--border-light) bg-(--surface-1)">
          <p className="text-xs text-(--text-muted) leading-5 max-w-2xl mx-auto">{DISCLAIMER}</p>
        </section>
      </div>
    </SiteShell>
  );
}
