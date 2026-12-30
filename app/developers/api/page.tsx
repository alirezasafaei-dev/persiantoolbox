import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { buildMetadata } from '@/lib/seo';
import { getAllPosts, getAllPostSlugs } from '@/lib/blog';
import { developerApiProducts } from '@/lib/developer-api-catalog';

export const metadata = buildMetadata({
  title: 'API رایگان فارسی برای توسعه‌دهندگان | PersianToolbox',
  description:
    'مرکز مستندات API عمومی PersianToolbox برای نرخ‌های مرجع بازار، قوانین حقوق ۱۴۰۵ و وضعیت سرویس؛ همراه OpenAPI و نمونه کد.',
  path: '/developers/api',
  keywords: [
    'api رایگان فارسی',
    'api ایرانی برای برنامه نویسان',
    'api نرخ ارز',
    'api حقوق ۱۴۰۵',
    'openapi فارسی',
  ],
});

const externalAiProviders = [
  {
    id: 'groq',
    reviewedOn: '2026-12-13',
    name: 'GroqCloud',
    description: 'API تولید متن و تبدیل گفتار به متن. سهمیه به مدل و حساب بستگی دارد.',
    quota:
      'نمونهٔ پلن رایگان برای GPT-OSS 20B: ۳۰ درخواست در دقیقه، ۱٬۰۰۰ درخواست در روز، ۸٬۰۰۰ توکن در دقیقه و ۲۰۰٬۰۰۰ توکن در روز.',
    prerequisites:
      'حساب و کلید GroqCloud لازم است. مستندات برای ارتقا به پلن Developer روش پرداخت می‌خواهند.',
    docsUrl: 'https://console.groq.com/docs/quickstart',
    limitsUrl: 'https://console.groq.com/docs/rate-limits',
    billingUrl: 'https://console.groq.com/docs/billing-faqs',
  },
  {
    id: 'cloudflare-workers-ai',
    reviewedOn: '2026-12-12',
    name: 'Cloudflare Workers AI',
    description: 'API اجرای مدل‌های هوش مصنوعی. نمونهٔ مدل متنی: Llama 3.2 1B Instruct.',
    quota:
      'پلن Workers Free روزانه ۱۰٬۰۰۰ Neuron سهمیه دارد که در ساعت ۰۰:۰۰ UTC بازنشانی می‌شود. بعضی مدل‌ها به پلن پولی یا اعتبار پیش‌پرداخت نیاز دارند.',
    prerequisites:
      'حساب Cloudflare، شناسهٔ حساب و توکن Workers AI لازم است. نیاز به کارت در منابع بررسی‌شده برای پلن رایگان مشخص نشده است.',
    docsUrl: 'https://developers.cloudflare.com/workers-ai/get-started/rest-api/',
    limitsUrl: 'https://developers.cloudflare.com/workers-ai/platform/pricing/',
  },
  {
    id: 'vercel-ai-gateway',
    reviewedOn: '2026-12-12',
    name: 'Vercel AI Gateway',
    description:
      'درگاه چند ارائه‌دهنده با API سازگار با OpenAI و Anthropic. فهرست مدل‌های واجد شرایط اعتبار رایگان را Vercel منتشر می‌کند.',
    quota:
      '۵ دلار اعتبار ماهانه برای مدل‌های واجد شرایط. سقف درخواست به مدل بستگی دارد. خرید اعتبار، تیم را به پلن پولی می‌برد و اعتبار رایگان ماهانه پایان می‌یابد.',
    prerequisites:
      'حساب تیمی و احراز هویت Vercel لازم است. برای مصرف اعتبار رایگان باید روش پرداخت معتبر ثبت کنید.',
    docsUrl: 'https://vercel.com/docs/ai-gateway',
    limitsUrl: 'https://vercel.com/docs/ai-gateway/pricing#free-and-paid-tiers',
    billingUrl: 'https://vercel.com/academy/ai-sdk/ai-sdk-dev-setup',
    usage: {
      description:
        'Vercel پلن Hobby را به استفادهٔ شخصی یا غیرتجاری محدود می‌کند. شرایط محصولات AI این شرکت استفاده در کشورها یا مناطق مشمول تحریم تجاری آمریکا را ممنوع می‌کند.',
      links: [
        { label: 'شرایط پلن Hobby', url: 'https://vercel.com/legal/terms' },
        { label: 'محدودیت‌های تجاری', url: 'https://vercel.com/legal/ai-product-terms' },
      ],
    },
  },
  {
    id: 'google-gemini',
    reviewedOn: '2026-12-13',
    name: 'Google Gemini API',
    description:
      'API تولید متن و تحلیل ورودی چندرسانه‌ای. Gemini 3.5 Flash-Lite نمونه‌ای از مدل‌های مشمول پلن رایگان است.',
    quota:
      'ورودی و خروجی مدل‌های منتخب در پلن رایگان هزینه ندارد. سقف درخواست و توکن به مدل و پروژه بستگی دارد و سهمیهٔ روزانه در نیمه‌شب به وقت اقیانوس آرام بازنشانی می‌شود. در پلن رایگان API، اتصال Gemini 3.5 Flash-Lite به Google Search ارائه نمی‌شود.',
    prerequisites:
      'حساب گوگل، پروژهٔ فعال و کلید API لازم است. بعضی پروژه‌ها به تأیید با دستگاه همراه نیاز دارند. ثبت روش پرداخت در مستندات برای ارتقا به پلن پولی آمده است.',
    docsUrl: 'https://aistudio.google.com/docs/api-key',
    limitsUrl: 'https://aistudio.google.com/docs/rate-limits',
    billingUrl: 'https://aistudio.google.com/docs/billing',
    usage: {
      description:
        'ایران در فهرست رسمی مناطق پشتیبانی‌شده نیست. گوگل برای عرضهٔ برنامه به کاربران منطقهٔ اقتصادی اروپا، بریتانیا یا سوئیس استفاده از سرویس پولی را الزامی می‌داند. سیاست استفاده از دادهٔ پلن رایگان را پیش از ارسال اطلاعات بررسی کنید.',
      links: [
        { label: 'قیمت‌گذاری مدل‌ها', url: 'https://aistudio.google.com/docs/pricing' },
        { label: 'مناطق پشتیبانی‌شده', url: 'https://aistudio.google.com/docs/available-regions' },
        { label: 'شرایط استفاده و سیاست داده', url: 'https://aistudio.google.com/docs/terms' },
        { label: 'تأیید پروژه', url: 'https://aistudio.google.com/docs/verification' },
      ],
    },
  },
];

const baseUrl = process.env['NEXT_PUBLIC_SITE_URL'] ?? 'https://persiantoolbox.ir';

const aiApiGuideSlugs = ['free-llm-api', 'api-key-security', 'llm-api-rate-limit-429'];

export default function ApiDocsPage() {
  const availableSlugs = new Set(getAllPostSlugs());
  const postsBySlug = new Map(getAllPosts().map((post) => [post.slug, post]));
  const aiApiGuides = aiApiGuideSlugs.flatMap((slug) => {
    const post = postsBySlug.get(slug);
    return post && availableSlugs.has(slug) ? [post] : [];
  });
  return (
    <SiteShell containerClassName="py-10">
      <div className="space-y-12">
        <header className="section-surface space-y-5 p-6 md:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-(--border-light) bg-(--surface-1) px-4 py-2 text-xs font-semibold text-(--text-muted)">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            Public API v8
          </div>
          <h1 className="text-3xl font-black text-(--text-primary) md:text-4xl">
            APIهای عمومی PersianToolbox
          </h1>
          <p className="max-w-3xl leading-8 text-(--text-secondary)">
            endpointهای عمومی و بدون کلید برای داده‌های نسخه‌دار فارسی و مانیتورینگ سرویس. هر محصول
            صفحه مستقل، قرارداد پاسخ، سیاست cache و نمونه کد دارد.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/openapi.json"
              className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-(--text-inverted)"
            >
              دریافت OpenAPI 3.1
            </a>
            <Link
              href="/developers"
              className="rounded-full border border-(--border-light) px-5 py-3 text-sm font-bold text-(--text-primary)"
            >
              مرکز توسعه‌دهندگان
            </Link>
            <a
              href="https://github.com/alirezasafaei-dev/persiantoolbox/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-(--border-light) px-5 py-3 text-sm font-bold text-(--text-primary)"
            >
              گزارش مشکل API
            </a>
          </div>
        </header>

        <section className="space-y-5">
          <div>
            <h2 className="text-2xl font-black text-(--text-primary)">محصولات عمومی API</h2>
            <p className="mt-2 text-sm leading-7 text-(--text-muted)">
              فقط endpointهای مناسب مصرف عمومی و دارای قرارداد مستند در این فهرست نمایش داده
              می‌شوند.
            </p>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {developerApiProducts.map((product) => (
              <article
                key={product.id}
                className="flex h-full flex-col rounded-lg border border-(--border-light) bg-(--surface-1) p-6"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-[rgb(var(--color-success-rgb)/0.12)] px-3 py-1 text-xs font-black text-success">
                    {product.method}
                  </span>
                  <code dir="ltr" className="text-xs text-(--text-muted)">
                    {product.endpoint}
                  </code>
                </div>
                <h3 className="text-xl font-black text-(--text-primary)">{product.title}</h3>
                <p className="mt-3 flex-1 text-sm leading-7 text-(--text-secondary)">
                  {product.description}
                </p>
                <div className="mt-5 space-y-2 text-xs leading-6 text-(--text-muted)">
                  <p>{product.rateLimit}</p>
                  <p>{product.cachePolicy}</p>
                </div>
                <Link
                  href={product.docsPath}
                  className="mt-5 inline-flex font-bold text-primary hover:underline"
                >
                  مشاهده مستندات و نمونه کد
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-6">
            <h2 className="mb-4 text-xl font-black text-(--text-primary)">Base URL</h2>
            <pre
              dir="ltr"
              className="overflow-x-auto rounded-md bg-(--surface-2) p-4 text-sm text-primary"
            >
              {baseUrl}
            </pre>
            <p className="mt-4 text-sm leading-7 text-(--text-muted)">
              endpointهای داده معرفی‌شده در این صفحه در حال حاضر بدون API key قابل استفاده‌اند. برای
              جلوگیری از اختلال، محدودیت مصرف، ETag و cache headers هر endpoint را رعایت کنید.
            </p>
          </div>

          <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-6">
            <h2 className="mb-4 text-xl font-black text-(--text-primary)">شروع سریع</h2>
            <pre
              dir="ltr"
              className="overflow-x-auto whitespace-pre-wrap rounded-md bg-(--surface-2) p-4 text-xs leading-6 text-(--text-secondary)"
            >
              {`const response = await fetch(
  'https://persiantoolbox.ir/api/data/salary-laws'
);

if (!response.ok) throw new Error('API request failed');
const data = await response.json();`}
            </pre>
          </div>
        </section>

        <section
          id="external-ai-apis"
          aria-labelledby="external-ai-apis-title"
          className="space-y-5"
        >
          <div className="space-y-2">
            <h2 id="external-ai-apis-title" className="text-2xl font-black text-(--text-primary)">
              APIهای هوش مصنوعی شخص ثالث
            </h2>
            <p className="text-sm leading-7 text-(--text-secondary)">
              حساب، کلید، سهمیه و پشتیبانی هر سرویس به همان ارائه‌دهنده مربوط است. دسترسی مستقیم از
              ایران در این بررسی آزمایش نشده است.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {externalAiProviders.map((provider) => (
              <article
                key={provider.id}
                id={provider.id}
                className="space-y-3 rounded-lg border border-(--border-light) bg-(--surface-1) p-6"
              >
                <h3 className="text-xl font-black text-(--text-primary)">
                  <bdi>{provider.name}</bdi>
                </h3>
                <p className="text-sm leading-7 text-(--text-secondary)">{provider.description}</p>
                <p className="text-sm leading-7 text-(--text-secondary)">{provider.quota}</p>
                <p className="text-sm leading-7 text-(--text-secondary)">
                  {provider.prerequisites}
                </p>
                {provider.usage ? (
                  <p className="text-sm leading-7 text-(--text-secondary)">
                    {provider.usage.description}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-4 text-sm">
                  <a href={provider.docsUrl} className="text-primary underline">
                    مستندات API
                  </a>
                  <a href={provider.limitsUrl} className="text-primary underline">
                    سهمیه و محدودیت‌ها
                  </a>
                  {provider.billingUrl ? (
                    <a href={provider.billingUrl} className="text-primary underline">
                      شرایط پرداخت
                    </a>
                  ) : null}
                  {provider.usage?.links.map(({ label, url }) => (
                    <a key={url} href={url} className="text-primary underline">
                      {label}
                    </a>
                  ))}
                </div>
                <p className="text-xs text-(--text-muted)">
                  آخرین بررسی مستندات رسمی{' '}
                  <time dateTime={provider.reviewedOn}>
                    <bdi>{provider.reviewedOn}</bdi>
                  </time>
                </p>
              </article>
            ))}
          </div>
        </section>

        <nav aria-label="راهنماها و ابزارهای هوش مصنوعی" className="flex flex-wrap gap-4 text-sm">
          {aiApiGuides.map((guide) => (
            <Link
              key={guide.slug}
              prefetch={false}
              href={`/blog/${guide.slug}`}
              className="text-primary underline"
            >
              {guide.title}
            </Link>
          ))}
          <Link href="/ai" className="text-primary underline">
            کاتالوگ ابزارهای هوش مصنوعی
          </Link>
        </nav>

        <section className="rounded-lg border border-warning bg-[rgb(var(--color-warning-rgb)/0.08)] p-6">
          <h2 className="mb-3 text-xl font-black text-(--text-primary)">قواعد مصرف مسئولانه</h2>
          <ul className="list-disc space-y-2 ps-6 text-sm leading-7 text-(--text-secondary)">
            <li>مقدار freshness، sources، version و updatedAt را پیش از استفاده بررسی کنید.</li>
            <li>API بازار، نرخ معامله یا بازار آزاد ایران را تضمین نمی‌کند.</li>
            <li>dataset حقوق جایگزین متن رسمی قانون یا مشاوره حسابداری و حقوقی نیست.</li>
            <li>برای polling از cache headers، ETag و فاصله زمانی منطقی استفاده کنید.</li>
          </ul>
        </section>
      </div>
    </SiteShell>
  );
}
