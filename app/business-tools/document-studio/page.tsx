import dynamic from 'next/dynamic';
import PageFaq from '@/components/seo/PageFaq';
import SiteShell from '@/components/ui/SiteShell';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getPack3FaqAnswer } from '@/lib/pricing/pricingSnippets';
import type { BusinessDocumentType } from '@/lib/business-documents/types';

const VALID_TYPES = ['invoice', 'proforma', 'receipt'] as const;

export const revalidate = 3600;

const DocumentStudio = dynamic(
  () => import('@/components/features/business-documents/DocumentStudio'),
  {
    loading: () => (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-(--text-muted) text-sm">در حال بارگذاری...</div>
      </div>
    ),
  },
);

export const metadata = buildMetadata({
  title: 'فاکتورساز و رسیدساز آنلاین | فاکتور فروش و پیش‌فاکتور رایگان',
  description:
    'فاکتور، پیش‌فاکتور و رسید دریافت وجه را در مرورگر بسازید. چاپ و HTML با واترمارک رایگان است. دانلود مستقیم PDF و Word با اعتبار یا اشتراک انجام می‌شود.',
  path: '/business-tools/document-studio',
  keywords: ['ساخت فاکتور', 'فاکتور آنلاین', 'پیش‌فاکتور', 'رسید دریافت وجه', 'فاکتور PDF'],
});

export default async function DocumentStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  const pack3PricingFaq = await getPack3FaqAnswer(
    ' و نیازی به اشتراک ماهانه ندارد. پیش‌نمایش، چاپ و خروجی HTML رایگان است.',
  );
  const typeParam =
    params.type && (VALID_TYPES as readonly string[]).includes(params.type)
      ? (params.type as BusinessDocumentType)
      : undefined;

  const faq = [
    {
      question: 'آیا ساخت فاکتور رایگان است؟',
      answer:
        'بله. پیش‌نمایش، دانلود HTML و چاپ با واترمارک رایگان است. دانلود مستقیم PDF و Word به اعتبار یا اشتراک نیاز دارد.',
    },
    {
      question: 'آیا اطلاعات فاکتور به سرور ارسال می‌شود؟',
      answer:
        'محتوای سند در مرورگر شما پردازش می‌شود. ورود به حساب یا بررسی اعتبار خروجی به ارتباط با سرور نیاز دارد.',
    },
    {
      question: 'آیا فاکتور ساخته شده رسمی است؟',
      answer:
        'خروجی‌ها برای استفاده عمومی و اداری مناسب هستند، اما جایگزین مشاوره حرفه‌ای یا مراجع رسمی نیستند.',
    },
    {
      question: 'پیش‌نویس من کجا ذخیره می‌شود؟',
      answer:
        'سند تازه به‌طور پیش‌فرض در همین تب می‌ماند. می‌توانید ذخیره موقت را خاموش کنید یا سند را روی این دستگاه نگه دارید. افراد دیگر همین مرورگر به نسخه‌های ذخیره‌شده دسترسی دارند. حذف یک سند، پروفایل ذخیره‌شده را پاک نمی‌کند.',
    },
    { question: 'هزینه خروجی حرفه‌ای چقدر است؟', answer: pack3PricingFaq },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای کسب‌وکار', url: `${siteUrl}/business-tools` },
          { name: 'فاکتورساز و رسیدساز', url: `${siteUrl}/business-tools/document-studio` },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <section
          aria-labelledby="document-studio-intro"
          className="mb-6 space-y-3 rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
        >
          <h2 id="document-studio-intro" className="text-xl font-bold text-(--text-primary)">
            فاکتور فروش، پیش‌فاکتور و رسید دریافت وجه
          </h2>
          <p className="leading-7 text-(--text-secondary)">
            برای فروش کالا یا خدمات، اطلاعات طرفین و اقلام را وارد کنید و یک پیش‌نویس سند کسب‌وکار
            قابل چاپ آماده کنید. نوع سند را می‌توانید بین فاکتور، پیش‌فاکتور و رسید دریافت وجه
            انتخاب کنید.
          </p>
          <p className="text-sm leading-7 text-(--text-muted)">
            پردازش در مرورگر انجام می‌شود و خروجی ابزار جایگزین نرم‌افزار حسابداری یا تأیید رسمی
            مراجع مالی نیست.
          </p>
        </section>
        <DocumentStudio {...(typeParam ? { initialDocumentType: typeParam } : {})} />
        <PageFaq id="document-studio-faq" items={faq} />
      </div>
    </SiteShell>
  );
}
