import { getCategoryLinks } from '@/lib/category-catalog';
import Link from 'next/link';
import Script from 'next/script';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { DISCLAIMER, PRIVACY_TEXT } from '@/lib/business-documents/types';

export const metadata = buildMetadata({
  title: 'ابزارهای کسب‌وکار رایگان | فاکتور ساز، رسید ساز و صورتحساب آنلاین',
  description:
    'ابزارهای حرفه‌ای کسب‌وکار: فاکتور فروش، پیش‌فاکتور، رسید دریافت وجه و صورتحساب. چاپ و HTML رایگان با واترمارک، دانلود مستقیم PDF و Word با اعتبار یا اشتراک.',
  path: '/business-tools',
  keywords: [
    'فاکتور ساز آنلاین',
    'پیش فاکتور ساز',
    'رسید ساز',
    'صورتحساب آنلاین',
    'ساخت فاکتور PDF',
    'ابزار ساخت سند کسب‌وکار',
  ],
});

const businessTools = [
  {
    id: 'invoice',
    title: 'فاکتور فروش',
    description: 'پیش‌نویس فاکتور فروش کالا یا خدمات با اطلاعات فروشنده و خریدار',
    icon: '🧾',
    path: '/business-tools/document-studio?type=invoice',
  },
  {
    id: 'proforma',
    title: 'پیش‌فاکتور',
    description: 'پیش‌نویس فاکتور برای اعلام قیمت و شرایط قبل از صدور فاکتور نهایی',
    icon: '📋',
    path: '/business-tools/document-studio?type=proforma',
  },
  {
    id: 'receipt',
    title: 'رسید دریافت وجه',
    description: 'تأییدیه دریافت وجه از خریدار یا طرف قرارداد',
    icon: '💰',
    path: '/business-tools/document-studio?type=receipt',
  },
];

const faqItems = [
  {
    q: 'آیا این ابزار جایگزین نرم‌افزار حسابداری است؟',
    a: 'خیر. این ابزار صرفاً برای ساخت پیش‌نویس اسناد کسب‌وکار طراحی شده و جایگزین نرم‌افزار حسابداری نیست.',
  },
  {
    q: 'آیا اطلاعات من ارسال می‌شود؟',
    a: 'محتوای سند در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
  },
  {
    q: 'آیا خروجی رسمی مالیاتی است؟',
    a: 'خیر، خروجی قابل ویرایش است و مسئولیت استفاده با کاربر است.',
  },
  {
    q: 'نسخه رایگان چه محدودیتی دارد؟',
    a: 'چاپ و دانلود HTML با واترمارک رایگان است. برای هر نوع سند تا ۳ پیش‌نویس روی دستگاه ذخیره می‌شود. دانلود مستقیم PDF و Word به اعتبار یا اشتراک نیاز دارد.',
  },
  {
    q: 'نسخه پریمیوم چه امکاناتی دارد؟',
    a: 'دانلود مستقیم PDF و Word بدون واترمارک و امکان نگهداری پیش‌نویس‌های بیشتر روی دستگاه.',
  },
];

export default function BusinessToolsPage() {
  return (
    <SiteShell containerClassName="py-10">
      <Script
        id="business-tools-breadcrumb"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl },
              { '@type': 'ListItem', position: 2, name: 'ابزارهای کسب‌وکار' },
            ],
          }),
        }}
      />
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای کسب‌وکار', url: `${siteUrl}/business-tools` },
        ]}
      />
      <div className="max-w-4xl mx-auto space-y-10">
        <section className="text-center space-y-3">
          <h1 className="text-3xl md:text-4xl font-black text-(--text-primary)">
            ابزارهای کسب‌وکار
          </h1>
          <p className="mx-auto max-w-2xl text-(--text-secondary) text-sm leading-7">
            ابزارهای حرفه‌ای برای ساخت اسناد مالی و اداری: فاکتور فروش، پیش‌فاکتور و رسید دریافت
            وجه. چاپ و دانلود HTML با واترمارک رایگان است. برای دانلود مستقیم PDF و Word به اعتبار
            یا اشتراک نیاز دارید.
          </p>
          {getCategoryLinks('business-tools').map((tool) => (
            <Link
              className="inline-flex min-h-11 items-center text-primary underline"
              key={tool.id}
              href={tool.path}
              prefetch={false}
            >
              {tool.title}
            </Link>
          ))}
        </section>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {businessTools.map((t) => (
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
            {faqItems.map((item) => (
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

        <section className="space-y-4">
          <section className="text-center p-5 rounded-lg border border-(--border-light) bg-(--surface-1)">
            <p className="text-xs text-(--text-muted) leading-5 max-w-2xl mx-auto">{DISCLAIMER}</p>
          </section>
          <section className="text-center p-5 rounded-lg border border-(--border-light) bg-(--surface-1)">
            <p className="text-xs text-(--text-muted) leading-5 max-w-2xl mx-auto">
              {PRIVACY_TEXT}
            </p>
          </section>
        </section>
      </div>
    </SiteShell>
  );
}
