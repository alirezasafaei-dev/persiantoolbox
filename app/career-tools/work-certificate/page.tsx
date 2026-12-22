import Link from 'next/link';
import dynamic from 'next/dynamic';
import { getCspNonce } from '@/lib/csp';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolWithMetadataOverride } from '@/lib/tool-metadata-overrides';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';

export const revalidate = 3600;

const WorkCertificateForm = dynamic(
  () => import('@/components/features/work-certificate/WorkCertificateForm'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

const tool = getToolWithMetadataOverride('/career-tools/work-certificate');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default async function WorkCertificatePage() {
  const pack3PricingFaq = await getPack3FaqAnswer(' و نیازی به اشتراک ماهانه ندارد.');

  const nonce = await getCspNonce();
  const questions = [
    {
      '@type': 'Question',
      name: 'آیا گواهی سابقه کار رسمی است؟',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'این گواهی یک پیش‌نویس بر اساس اطلاعات واردشده توسط شماست و جایگزین گواهی رسمی اداره کار یا سازمان اداری و استخدامی نیست.',
      },
    },
    {
      '@type': 'Question',
      name: 'آیا اطلاعات من به سرور ارسال می‌شود؟',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'محتوای گواهی در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
      },
    },
    {
      '@type': 'Question',
      name: 'گواهی دو زبانه چیست؟',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'این پیش‌نویس متن فارسی و انگلیسی دارد. دربارهٔ نیاز به ترجمهٔ رسمی یا مهر کارفرما از دریافت‌کننده بپرسید.',
      },
    },
    {
      '@type': 'Question',
      name: 'هزینه خروجی حرفه‌ای چقدر است؟',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `دانلود مستقیم PDF و Word به دسترسی حرفه‌ای نیاز دارد. چاپ رایگان است و فایل HTML رایگان با واترمارک ارائه می‌شود. ${pack3PricingFaq}`,
      },
    },
  ];
  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای شغلی', url: `${siteUrl}/career-tools` },
          { name: 'گواهی سابقه کار', url: `${siteUrl}/career-tools/work-certificate` },
        ]}
      />
      <script
        id="work-certificate-faq"
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: questions,
          }).replace(/</g, '\\u003c'),
        }}
      />
      <div className="max-w-3xl mx-auto">
        <h1 className="mb-4 text-2xl font-bold text-(--text-primary) md:text-3xl">
          گواهی سابقه کار حرفه‌ای
        </h1>
        <section
          aria-labelledby="work-certificate-intro"
          className="mb-6 space-y-3 rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
        >
          <h2 id="work-certificate-intro" className="text-xl font-bold text-(--text-primary)">
            ساخت و چاپ گواهی اشتغال به کار
          </h2>
          <p className="leading-7 text-(--text-secondary)">
            اطلاعات شغلی و مشخصات کارفرما را وارد کنید و پیش‌نمایش گواهی را ببینید. چاپ رایگان است و
            فایل HTML رایگان با واترمارک ارائه می‌شود. دانلود مستقیم PDF و Word به دسترسی حرفه‌ای
            نیاز دارد.
          </p>
          <p className="text-sm leading-7 text-(--text-muted)">
            برای ارائه به بانک، ویزا و شرکت‌ها، متن پیش‌نویس و شرایط تأیید کارفرما را با الزامات
            دریافت‌کننده تطبیق دهید.
          </p>
        </section>
        <WorkCertificateForm />
        <section
          aria-labelledby="work-certificate-examples"
          className="mt-10 space-y-5 rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
        >
          <h2 id="work-certificate-examples" className="text-xl font-bold text-(--text-primary)">
            نمونه متن گواهی اشتغال به کار و سابقه کار
          </h2>
          <p className="leading-7 text-(--text-secondary)">
            عبارت‌های داخل کروشه را با اطلاعات واقعی جایگزین کنید. برای ساخت فایل، همین مشخصات را در
            فرم بالا وارد کنید و پیش‌نمایش را بررسی کنید.
          </p>
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-(--text-primary)">نمونه برای فرد شاغل</h3>
            <blockquote className="rounded-md bg-(--surface-2) p-4 leading-8 text-(--text-secondary)">
              گواهی می‌شود [نام و نام خانوادگی] از تاریخ [تاریخ شروع] تاکنون در شرکت [نام شرکت] با
              سمت [عنوان شغلی] مشغول به کار است. این گواهی به درخواست نامبرده جهت ارائه به [نام
              دریافت‌کننده] تنظیم شده است.
            </blockquote>
            <p className="text-sm leading-7 text-(--text-muted)">
              در فرم، گزینهٔ «هنوز مشغول به کار است» را فعال کنید. تاریخ شروع باید تاریخ واقعی آغاز
              همکاری باشد.
            </p>
          </div>
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-(--text-primary)">
              نمونه برای همکاری پایان‌یافته
            </h3>
            <blockquote className="rounded-md bg-(--surface-2) p-4 leading-8 text-(--text-secondary)">
              گواهی می‌شود [نام و نام خانوادگی] از تاریخ [تاریخ شروع] تا تاریخ [تاریخ پایان] در شرکت
              [نام شرکت] با سمت [عنوان شغلی] همکاری داشته است. این گواهی به درخواست نامبرده جهت
              ارائه به [نام دریافت‌کننده] تنظیم شده است.
            </blockquote>
            <p className="text-sm leading-7 text-(--text-muted)">
              گزینهٔ اشتغال فعلی را غیرفعال و تاریخ پایان همکاری را وارد کنید. تاریخ پایان باید
              برابر یا پس از تاریخ شروع باشد.
            </p>
          </div>
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-(--text-primary)">
              تکمیل گواهی برای ارائه به بانک
            </h3>
            <p className="leading-7 text-(--text-secondary)">
              نام بانک یا شعبه و هدف ارائه را در «توضیحات اضافی» بنویسید. اگر بانک مبلغ حقوق را
              خواسته است، آن را در فیلد «آخرین حقوق (ریال)» وارد کنید. اطلاعات صادرکننده و تاریخ
              صدور را تکمیل و شرایط تأیید، مهر یا امضای موردنیاز را از کارفرما و بانک دریافت‌کننده
              بررسی کنید.
            </p>
            <p className="text-sm leading-7 text-(--text-muted)">
              در پایان، متن و تاریخ‌ها را در پیش‌نمایش بخوانید و سپس از بخش دانلود، خروجی موردنیاز
              را انتخاب کنید. شرایط نسخه و قالب انتخابی در همان بخش نمایش داده می‌شود.
            </p>
          </div>
          <p className="text-sm leading-7 text-(--text-secondary)">
            اگر کارفرما برای صدور گواهی نامهٔ کتبی می‌خواهد، از ابزار نامهٔ اداری برای{' '}
            <Link className="text-primary underline" href="/writing-tools/formal-letter">
              نوشتن درخواست صدور گواهی
            </Link>{' '}
            استفاده کنید.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-bold text-(--text-primary)">
            پرسش‌های متداول گواهی اشتغال به کار
          </h2>
          {questions.map(({ name, acceptedAnswer }) => (
            <details key={name} className="rounded-lg border border-(--border-light) p-4">
              <summary className="cursor-pointer font-semibold">{name}</summary>
              <p className="mt-2 leading-7 text-(--text-secondary)">{acceptedAnswer.text}</p>
            </details>
          ))}
        </section>
      </div>
    </SiteShell>
  );
}
