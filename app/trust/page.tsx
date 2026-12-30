import Link from 'next/link';
import PageFaq from '@/components/seo/PageFaq';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import SiteShell from '@/components/ui/SiteShell';
import { getCtaForPlacement } from '@/lib/cta-registry';
import { buildMetadata, siteUrl } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'شفافیت فنی - جعبه ابزار فارسی',
  description:
    'نگاه فنی به نحوه عملکرد جعبه ابزار فارسی: پردازش محلی، رفتار شبکه، تحلیل‌گر و حریم خصوصی.',
  path: '/trust',
  robots: { index: true, follow: true },
});

const dataClasses = [
  {
    category: 'فایل‌های کاربر',
    items: ['فایل‌های PDF', 'تصاویر و ورودی ابزارهای محلی'],
    location: 'مرورگر شما',
    sentToServer: false,
    description:
      'ویرایش فایل‌های PDF و تصویر در مرورگر انجام می‌شود. قابلیت‌های آنلاین در ردیف‌های بعد آمده‌اند.',
  },
  {
    category: 'گفت‌وگوی هوش مصنوعی (پس از فعال‌سازی)',
    items: ['پیام فعلی', 'بخش محدودی از تاریخچه مکالمه'],
    location: 'Cloudflare Workers AI از طریق سرور ایران',
    sentToServer: true,
    transfer: 'هنگام ارسال پیام',
    description:
      'متن چت برای ساخت پاسخ ارسال می‌شود. سایت تاریخچه پیام‌ها را در دیتابیس ذخیره نمی‌کند و شمارنده سهمیه فاقد متن چت است. ذخیرهٔ گفت‌وگو و پیش‌نویس در مرورگر اختیاری است.',
  },
  {
    category: 'تصویرساز آنلاین (در صورت فعال بودن)',
    items: ['توضیح تصویر'],
    location: 'سرور سایت و ارائه‌دهندهٔ تصویرساز FlatAI',
    sentToServer: true,
    transfer: 'پس از رضایت و درخواست ساخت تصویر',
    description:
      'توضیح و نتیجه به‌طور موقت در سرور سایت نگهداری می‌شوند. داده‌های حساس وارد نکنید.',
  },
  {
    category: 'داده‌های محاسباتی',
    items: ['مقادیر وام', 'نرخ سود', 'تاریخ تبدیل‌شده'],
    location: 'مرورگر شما، با امکان ذخیرهٔ اختیاری سناریوهای وام و حقوق روی همین دستگاه',
    sentToServer: false,
  },
  {
    category: 'تاریخچه استفاده',
    items: ['تعداد بازدید از صفحهٔ ابزار', 'زمان آخرین بازدید ثبت‌شده'],
    location: 'localStorage مرورگر',
    sentToServer: false,
    description:
      'هر ابزار در ۲۴ ساعت حداکثر یک بازدید ثبت می‌کند. این آمار بین کاربران همین مرورگر مشترک است و از بخش حساب پاک می‌شود.',
  },
  {
    category: 'رویدادهای تحلیلی',
    items: ['بازدید صفحهٔ عمومی'],
    location: 'سرور سایت و در صورت فعال‌بودن، Google Analytics',
    sentToServer: true,
    conditional: true,
    transfer: 'با رضایت',
    description: 'فقط با رضایت صریح شما ارسال می‌شود. بدون محتوای فایل یا اطلاعات شخصی.',
  },
  {
    category: 'خطاها',
    items: ['پیام خطا', 'Stack trace', 'آدرس صفحه'],
    location: 'سرور خودمیزبان',
    sentToServer: true,
    transfer: 'فقط خطاها',
    description: 'فقط در حالت production ارسال می‌شود. بدون اطلاعات شخصی یا محتوای فایل.',
  },
];

const networkBehaviors = [
  {
    type: 'خودمیزبان',
    requests: [
      'API تحلیل‌گر (/api/analytics)',
      'API خطاها (/api/errors)',
      'درگاه چت (/api/ai/chat)',
    ],
    blocked: false,
    description:
      'سرور سایت پیام چت را برای دریافت پاسخ به Cloudflare و توضیح تصویر را پس از رضایت شما به FlatAI می‌فرستد.',
  },
  {
    type: 'مسدود شده توسط CSP',
    requests: ['درخواست مستقیم مرورگر به ارائه‌دهندگان خارجی AI', 'ردیاب‌های خارجی غیرمجاز'],
    blocked: true,
    description:
      'CSP ارتباط مستقیم مرورگر با سرویس‌های خارجی نامجاز را محدود می‌کند؛ انتقال متن AI فقط سمت سرور انجام می‌شود.',
  },
];

const sensitiveTools = [
  {
    name: 'ادغام PDF',
    path: '/pdf-tools/merge/merge-pdf',
    risk: 'فایل‌ها در مرورگر ادغام می‌شوند',
  },
  {
    name: 'فشرده‌سازی PDF',
    path: '/pdf-tools/compress/compress-pdf',
    risk: 'فایل در مرورگر فشرده می‌شود',
  },
  {
    name: 'حذف رمز PDF',
    path: '/pdf-tools/security/decrypt-pdf',
    risk: 'رمز در مرورگر حذف می‌شود',
  },
  {
    name: 'تبدیل PDF به تصویر',
    path: '/pdf-tools/convert/pdf-to-image',
    risk: 'تبدیل در مرورگر انجام می‌شود',
  },
  {
    name: 'حذف پس‌زمینه تصویر',
    path: '/image-tools/image-background-remover',
    risk: 'پردازش در مرورگر انجام می‌شود',
  },
  { name: 'محاسبه وام', path: '/loan', risk: 'محاسبات کاملاً محلی هستند' },
  { name: 'محاسبه حقوق', path: '/salary', risk: 'محاسبات کاملاً محلی هستند' },
];

export default function TrustPage() {
  const auditCta = getCtaForPlacement('trust-page');
  const auditStartHref = auditCta
    ? auditCta.href.replace('/sample-report', '/audit')
    : 'https://audit.alirezasafaeisystems.ir/audit?utm_source=toolbox&utm_medium=tool_result&utm_campaign=audit&utm_content=trust-page';

  const faq = [
    {
      question: 'آیا اطلاعات من ذخیره می‌شود؟',
      answer:
        'ذخیرهٔ محاسبات روی این دستگاه اختیاری است. چت پیام را برای پاسخ‌گویی به سرویس ابری می‌فرستد. تصویرساز آنلاین با رضایت شما توضیح تصویر را ارسال و نتیجه را موقتاً نگهداری می‌کند. جزئیات در سیاست حریم خصوصی آمده است.',
    },
    {
      question: 'سایت چطور از ارتباط مرورگر محافظت می‌کند؟',
      answer:
        'سایت از HTTPS برای رمزگذاری ارتباط و از سیاست امنیتی محتوا برای محدود کردن منابع قابل بارگذاری در مرورگر استفاده می‌کند.',
    },
    {
      question: 'چه اطلاعاتی جمع‌آوری می‌شود؟',
      answer:
        'با رضایت شما، رویدادهایی مانند بازدید صفحه برای تحلیل آماری ثبت می‌شوند. ورود به حساب و بررسی اعتبار خروجی نیز به ارتباط با سرور نیاز دارند.',
    },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'امنیت و حریم خصوصی', url: `${siteUrl}/trust` },
        ]}
      />
      <div className="space-y-10">
        <section className="section-surface p-6 md:p-8">
          <div className="flex flex-col gap-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-(--border-light) bg-(--surface-1) px-4 py-2 text-xs font-semibold text-(--text-muted)">
              <span className="h-2 w-2 rounded-full bg-success" />
              شفافیت فنی
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-(--text-primary)">
              نگاه فنی به عملکرد سایت
            </h1>
            <p className="text-(--text-secondary) leading-7 max-w-3xl">
              این صفحه توضیح می‌دهد سایت چگونه کار می‌کند، چه داده‌هایی پردازش می‌شوند، و چه
              ارتباطات شبکه‌ای برقرار می‌شود. هدف شفافیت کامل فنی است.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-black text-(--text-primary)">طبقه‌بندی داده‌ها</h2>
          <p className="text-sm text-(--text-muted) leading-7">
            جدول زیر چند نمونه از داده‌های پردازش‌شده و محل پردازش آن‌ها را نشان می‌دهد.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">طبقه‌بندی داده‌ها و محل ذخیره‌سازی</caption>
              <thead>
                <tr className="border-b border-(--border-light)">
                  <th scope="col" className="text-start pb-3 font-bold text-(--text-primary)">
                    نوع داده
                  </th>
                  <th scope="col" className="text-start pb-3 font-bold text-(--text-primary)">
                    نمونه
                  </th>
                  <th scope="col" className="text-start pb-3 font-bold text-(--text-primary)">
                    محل پردازش یا ذخیره
                  </th>
                  <th scope="col" className="text-start pb-3 font-bold text-(--text-primary)">
                    ارسال به سرور
                  </th>
                </tr>
              </thead>
              <tbody>
                {dataClasses.map((row) => (
                  <tr key={row.category} className="border-b border-(--border-light)">
                    <td className="py-3 font-semibold text-(--text-primary)">{row.category}</td>
                    <td className="py-3 text-(--text-muted)">{row.items.join('، ')}</td>
                    <td className="py-3 text-(--text-muted)">{row.location}</td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${(() => {
                          if (row.sentToServer && row.conditional) {
                            return 'bg-[rgb(var(--color-warning-rgb)/0.15)] text-warning';
                          }
                          if (row.sentToServer) {
                            return 'bg-[rgb(var(--color-info-rgb)/0.15)] text-info';
                          }
                          return 'bg-[rgb(var(--color-success-rgb)/0.15)] text-success';
                        })()}`}
                      >
                        {row.transfer ?? 'خیر'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-black text-(--text-primary)">رفتار شبکه</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {networkBehaviors.map((behavior) => (
              <div
                key={behavior.type}
                className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-2 w-2 rounded-full ${
                      behavior.blocked ? 'bg-danger' : 'bg-success'
                    }`}
                  />
                  <span className="text-sm font-bold text-(--text-primary)">{behavior.type}</span>
                </div>
                <p className="text-sm text-(--text-muted) leading-6">{behavior.description}</p>
                <ul className="space-y-1">
                  {behavior.requests.map((req) => (
                    <li key={req} className="text-xs text-(--text-muted) flex items-center gap-2">
                      <span aria-hidden="true" className="text-(--text-muted)">
                        •
                      </span>
                      <code className="rounded bg-(--surface-2) px-1.5 py-0.5">{req}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-black text-(--text-primary)">تحلیل‌گر و رضایت</h2>
          <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 space-y-3">
            <p className="text-sm text-(--text-secondary) leading-7">
              ثبت آمار بازدید فقط با رضایت شما انجام می‌شود. اگر Google Analytics در سایت فعال باشد،
              پس از پذیرش شما برای سنجش بازدید صفحات عمومی بارگذاری می‌شود و ممکن است از کوکی و
              اطلاعات فنی مرورگر استفاده کند. در{' '}
              <Link href="/privacy#cookie-settings" className="text-primary underline">
                تنظیمات کوکی‌ها
              </Link>{' '}
              می‌توانید انتخاب خود را تغییر دهید.
            </p>
            <ul className="space-y-2 text-sm text-(--text-muted)">
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 text-success">
                  ✓
                </span>
                <span>پیش‌فرض: ردیابی غیرفعال</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 text-success">
                  ✓
                </span>
                <span>با انتخاب «رد همه» در پیام کوکی‌ها، Google Analytics بارگذاری نمی‌شود.</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 text-success">
                  ✓
                </span>
                <span>متن ورودی ابزارها و محتوای اسناد به Google Analytics ارسال نمی‌شود.</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 text-success">
                  ✓
                </span>
                <span>
                  برای اطلاع از وضعیت تبلیغات، صفحهٔ{' '}
                  <Link href="/ads" className="text-primary hover:underline">
                    شفافیت تبلیغات
                  </Link>{' '}
                  را ببینید.
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-black text-(--text-primary)">ابزارهای حساس</h2>
          <p className="text-sm text-(--text-muted) leading-7">
            ابزارهای زیر با فایل‌های شخصی کار می‌کنند. تمام آن‌ها پردازش محلی دارند.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {sensitiveTools.map((tool) => (
              <Link
                key={tool.path}
                href={tool.path}
                className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 hover:border-primary transition-colors"
              >
                <div className="text-sm font-bold text-(--text-primary)">{tool.name}</div>
                <div className="text-xs text-(--text-muted) mt-1">{tool.risk}</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-black text-(--text-primary)">
            تفاوت ابزارهای محلی با ارزیابی وب‌سایت
          </h2>
          <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 space-y-3">
            <p className="text-sm text-(--text-secondary) leading-7">
              ابزارهای محلی سایت — مانند پردازش PDF، تصویر و محاسبات — در مرورگر اجرا می‌شوند و فایل
              یا متن حساس شما را برای پردازش ارسال نمی‌کنند. پیام‌های چت هوش مصنوعی از طریق سایت به
              Cloudflare Workers AI ارسال می‌شوند. تصویرساز آنلاین هم توضیح تصویر را با رضایت شما
              برای FlatAI می‌فرستد.
            </p>
            <p className="text-sm text-(--text-secondary) leading-7">
              <strong>ASDEV Audit</strong> محصول جداگانه‌ای است: برای بررسی فنی، سئو و امنیت یک
              وب‌سایت، باید آدرس عمومی همان سایت را وارد کنید تا سرویس بتواند صفحات قابل‌دسترس را
              ممیزی کند. این همان چیزی نیست که ابزارهای محلی انجام می‌دهند — و عمداً جدا نگه داشته
              شده تا وعده «محلی‌اول» جعبه ابزار فارسی حفظ شود.
            </p>
            <ul className="space-y-2 text-sm text-(--text-muted)">
              <li>ابزارهای محلی جعبه ابزار فارسی، فایل یا متن شما را در مرورگر پردازش می‌کنند.</li>
              <li>ASDEV Audit: URL عمومی سایت → ممیزی از بیرون (بدون آپلود فایل شخصی)</li>
              <li>
                محدودیت: Audit فقط صفحات عمومی را می‌بیند؛ پنل‌های ورود‌شده یا محتوای پشت لاگین را
                نمی‌خواند
              </li>
            </ul>
            {auditCta ? (
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={auditCta.href}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-(--text-inverted) hover:opacity-90 transition-opacity"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {auditCta.offer.emoji} {auditCta.offer.title}
                </a>
                <a
                  href={auditStartHref}
                  className="inline-flex items-center gap-2 rounded-md border border-(--border-light) bg-(--surface-2) px-4 py-2 text-sm font-semibold text-(--text-primary) hover:border-primary transition-colors"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  شروع ارزیابی رایگان
                </a>
              </div>
            ) : null}
          </div>
        </section>

        <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-6 space-y-3">
          <h2 className="text-lg font-black text-(--text-primary)">سیاست امنیتی محتوا (CSP)</h2>
          <p className="text-sm text-(--text-muted) leading-7">
            این سیاست، منابع مجاز برای مرورگر را مشخص می‌کند. برای نمونه، تقسیم PDF در مرورگر انجام
            می‌شود. در چت هوش مصنوعی، پیام برای ساخت پاسخ به سرویس ابری فرستاده می‌شود.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/privacy" className="text-sm font-semibold text-primary hover:underline">
              سیاست حریم خصوصی
            </Link>
            <Link
              href="/guides/privacy-local-first-guide"
              className="text-sm font-semibold text-primary hover:underline"
            >
              راهنمای حریم خصوصی محلی‌اول
            </Link>
          </div>
        </section>
        <PageFaq id="trust-faq-schema" items={faq} />
      </div>
    </SiteShell>
  );
}
