import dynamic from 'next/dynamic';
import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';

export const revalidate = 3600;

const FormalLetterForm = dynamic(
  () => import('@/components/features/formal-letter/FormalLetterForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'نامه اداری حرفه‌ای | ساخت آنلاین نامه رسمی اداری',
  description:
    'نامه درخواست، شکایت، استعلام یا معرفی را بسازید و پیش‌نمایش بگیرید. چاپ و دانلود HTML رایگان است. دانلود PDF و Word به دسترسی پریمیوم نیاز دارد.',
  path: '/writing-tools/formal-letter',
  keywords: ['نامه اداری', 'ساخت نامه اداری', 'نامه رسمی', 'نامه اداری آنلاین', 'نمونه نامه اداری'],
});

export default function FormalLetterPage() {
  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای نگارش', url: `${siteUrl}/writing-tools` },
          { name: 'نامه اداری', url: `${siteUrl}/writing-tools/formal-letter` },
        ]}
      />
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3">
          <h1
            id="formal-letter-title"
            className="text-2xl md:text-3xl font-bold text-(--text-primary)"
          >
            نامه اداری
          </h1>
          <p className="text-sm text-(--text-muted)">
            ساخت نامه اداری رسمی با قالب‌های حرفه‌ای — بدون نیاز به سرور
          </p>
        </header>
        <FormalLetterForm />
        <section
          className="space-y-4 rounded-xl border border-(--border-light) bg-(--surface-1) p-5"
          aria-labelledby="formal-letter-guide"
        >
          <h2 id="formal-letter-guide" className="text-xl font-bold text-(--text-primary)">
            راهنمای نوشتن و دریافت نامه اداری
          </h2>
          <p className="leading-7 text-(--text-secondary)">
            نوع نامه را انتخاب کنید و نام گیرنده، عنوان شغلی یا سمت او و موضوع نامه را بنویسید. برای
            نمونه، برای پیگیری یک درخواست، موضوع را «پیگیری درخواست شماره ۱۲۳» بگذارید و در متن
            شماره، تاریخ و اقدام مورد انتظار را ذکر کنید. نام و سمت گیرنده و فرستنده را در پیش‌نمایش
            بازبینی کنید.
          </p>
          <div className="space-y-2">
            <h3 className="font-semibold text-(--text-primary)">چه خروجی‌هایی در دسترس است؟</h3>
            <p className="leading-7 text-(--text-secondary)">
              پس از تأیید پیش‌نمایش و شرایط استفاده، می‌توانید نامه را رایگان چاپ کنید یا فایل HTML
              بگیرید. فایل HTML رایگان واترمارک دارد. دکمه‌های دانلود PDF و Word به دسترسی پریمیوم
              وابسته‌اند. گزینه‌ها و قیمت روز در{' '}
              <Link href="/pricing" className="font-medium text-primary underline">
                صفحه قیمت‌ها
              </Link>{' '}
              آمده‌اند.
            </p>
          </div>
          <p className="leading-7 text-(--text-secondary)">
            خروجی پیش‌نویس نامه است. اگر گیرنده سربرگ، شماره ثبت یا امضای سازمانی می‌خواهد، نامه را
            طبق روال همان سازمان ثبت و ارسال کنید.
          </p>
        </section>
      </div>
    </SiteShell>
  );
}
