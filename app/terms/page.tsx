import Link from 'next/link';
import { getCleanExportCreditCost } from '@/lib/export-products';
import { EXPORT_TOKEN_EXPIRY_SECONDS, RETRY_WINDOW_MINUTES } from '@/lib/pricing/exportCredits';
import SiteShell from '@/components/ui/SiteShell';
import { buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'قوانین استفاده - جعبه ابزار فارسی',
  description:
    'قوانین و شرایط استفاده از جعبه ابزار فارسی. حقوق کاربران، محدودیت‌ها و شرایط خدمات.',
  path: '/terms',
  keywords: ['قوانین', 'شرایط استفاده', 'قوانین سایت'],
});

export default function TermsPage() {
  return (
    <SiteShell containerClassName="py-10 space-y-8">
      <header className="section-surface p-6 md:p-8 space-y-3">
        <h1 className="text-3xl font-black text-(--text-primary)">قوانین و شرایط استفاده</h1>
        <p className="text-(--text-secondary) leading-7">
          این صفحه چارچوب استفاده از جعبه ابزار فارسی را مشخص می‌کند. استفاده از سایت به معنی پذیرش
          این قوانین است.
        </p>
        <p className="text-xs text-(--text-muted)">آخرین به‌روزرسانی: ۶ دی ۱۴۰۵</p>
      </header>

      <section id="professional-files" className="section-surface p-6 md:p-8 space-y-5">
        <h2 className="text-xl font-black text-(--text-primary)">۱. شرایط عمومی</h2>
        <ul className="space-y-3 text-sm leading-7 text-(--text-secondary)">
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            استفاده از ابزارهای پایه رایگان است. برای خرید و دریافت خروجی حرفه‌ای به حساب کاربری و
            اعتبار کافی نیاز دارید. پیش از خرید، مبلغ، مدت اعتبار و سقف روزانه را در{' '}
            <Link href="/pricing" className="text-primary underline">
              تعرفه‌ها
            </Link>{' '}
            بررسی کنید.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            خروجی بدون واترمارک فاکتور، رزومه یا گواهی{' '}
            {getCleanExportCreditCost('business').toLocaleString('fa-IR')} اعتبار و هر قرارداد{' '}
            {getCleanExportCreditCost('lease-agreement').toLocaleString('fa-IR')} اعتبار مصرف
            می‌کند. قالب فایل رایگان هر ابزار را پیش از تکمیل فرم ببینید. مجوز فنی ساخت فایل{' '}
            {EXPORT_TOKEN_EXPIRY_SECONDS.toLocaleString('fa-IR')} ثانیه اعتبار دارد. تکرار خروجی
            همان ابزار تا {RETRY_WINDOW_MINUTES.toLocaleString('fa-IR')} دقیقه پس از اولین خروجی
            موفق، اعتبار دیگری مصرف نمی‌کند. تاریخ انقضای طرح و مانده اعتبار در{' '}
            <Link href="/account" className="text-primary underline">
              حساب کاربری
            </Link>{' '}
            نمایش داده می‌شود.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            اگر مبلغ کسر شد یا وضعیت پرداخت نامشخص بود، دوباره پرداخت نکنید. وضعیت و رسید را در{' '}
            <Link href="/account#payment-history" className="text-primary underline">
              تاریخچهٔ پرداخت‌ها
            </Link>{' '}
            بررسی کنید. برای پیگیری پرداخت، اختلاف در اعتبار یا درخواست بازگشت وجه از{' '}
            <Link href="/support" className="text-primary underline">
              پشتیبانی
            </Link>{' '}
            کمک بگیرید. رمز و اطلاعات کارت را ارسال نکنید.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            مسئولیت صحت ورودی‌ها و خروجی‌ها بر عهده کاربر است. خروجی‌ها برای تصمیم‌گیری اولیه هستند.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            استفاده از سایت برای اهداف غیرقانونی، سوءاستفاده فنی، یا تلاش برای اختلال مجاز نیست.
          </li>
        </ul>
      </section>

      <section className="section-surface p-6 md:p-8 space-y-5">
        <h2 className="text-xl font-black text-(--text-primary)">۲. حریم خصوصی</h2>
        <ul className="space-y-3 text-sm leading-7 text-(--text-secondary)">
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            در ابزارهای محلی مانند تقسیم PDF، فایل در مرورگر پردازش می‌شود. در چت هوش مصنوعی، پیام
            شما برای دریافت پاسخ به سرویس ابری ارسال می‌شود.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            در صورت ثبت‌نام اختیاری، ایمیل و رمز عبور هش‌شده ذخیره می‌شود.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            اطلاعات شخصی کاربران به اشخاص ثالث فروخته یا واگذار نمی‌شود. در تصویرساز آنلاین، توضیح
            تصویر با رضایت شما برای پردازش به ارائه‌دهنده ارسال می‌شود.
          </li>
        </ul>
      </section>

      <section className="section-surface p-6 md:p-8 space-y-5">
        <h2 className="text-xl font-black text-(--text-primary)">۳. محدودیت مسئولیت</h2>
        <ul className="space-y-3 text-sm leading-7 text-(--text-secondary)">
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            خروجی ابزارهای مالی جایگزین مشاوره مالی حرفه‌ای نیست.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            قوانین مالیاتی و حقوقی ممکن است تغییر کنند. همیشه با قوانین رسمی تطبیق دهید.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            سایت تضمینی برای دقت ۱۰۰٪ خروجی‌ها ارائه نمی‌دهد.
          </li>
        </ul>
      </section>

      <section className="section-surface p-6 md:p-8 space-y-5">
        <h2 className="text-xl font-black text-(--text-primary)">۴. حقوق مالکیت</h2>
        <ul className="space-y-3 text-sm leading-7 text-(--text-secondary)">
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            محتوای آموزشی و طراحی سایت متعلق به جعبه ابزار فارسی است.
          </li>
          <li className="rounded-md border border-(--border-light) bg-(--surface-1) p-4">
            کپی‌برداری غیرمجاز از محتوا یا ابزارها ممنوع است.
          </li>
        </ul>
      </section>

      <section className="section-surface p-6 md:p-8 space-y-5">
        <h2 className="text-xl font-black text-(--text-primary)">۵. تغییرات</h2>
        <p className="text-sm leading-7 text-(--text-secondary)">
          این قوانین ممکن است بدون اطلاع قبلی تغییر کنند. استفاده مداوم از سایت به معنی پذیرش آخرین
          نسخه قوانین است.
        </p>
      </section>
    </SiteShell>
  );
}
