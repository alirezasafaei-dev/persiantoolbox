import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const DateConverterPage = dynamic(() =>
  import('@/components/features/date-tools/DateConverter').then((m) => m.default),
);

const tool = {
  ...getToolByPathOrThrow('/date-tools/shamsi-gregorian'),
  content: {
    intro:
      'برای تبدیل تاریخ تولد یا یک روز مشخص، تقویم مبدأ را انتخاب کنید. این برنامه در مرورگر کار می‌کند و تاریخ شما را به سرور نمی‌فرستد.',
    sections: [
      {
        heading: 'نمونه تبدیل تاریخ',
        paragraphs: [
          '۱ فروردین ۱۴۰۳ برابر با ۲۰ مارس ۲۰۲۴ است.',
          'اگر فرم از شما تاریخ میلادی را به ترتیب سال، ماه و روز می‌خواهد، برای این مثال 2024-03-20 را وارد کنید. اگر ترتیب روز، ماه و سال است، همان تاریخ را به شکل 20/03/2024 بنویسید.',
          'در جهت برگشت، ۲۰ مارس ۲۰۲۵ برابر با ۳۰ اسفند ۱۴۰۳ است. روز بعد، ۲۱ مارس، اول فروردین ۱۴۰۴ است. به همین دلیل کم‌کردن یک عدد ثابت از سال میلادی همیشه جواب درست نمی‌دهد.',
        ],
      },
    ],
    steps: [
      'جهت تبدیل «شمسی به میلادی» یا «میلادی به شمسی» را انتخاب کنید.',
      'سال، ماه و روز را جدا وارد کنید یا تاریخ کامل را به ترتیب سال، ماه و روز مثل ۱۴۰۳/۰۱/۰۱ در یک کادر بچسبانید.',
      'روی صفحه‌کلید عددی، سال چهاررقمی، ماه دورقمی و روز دورقمی را پشت سر هم در کادر سال بنویسید. برای نمونه ۱۴۰۳۰۱۰۱ را امتحان کنید.',
      'معادل تاریخ بلافاصله نمایش داده می‌شود. برای برداشتن خروجی عددی، دکمهٔ «کپی» را بزنید.',
    ],
    links: [
      {
        href: '/date-tools/age-calculator',
        label: 'محاسبه سن با تاریخ تولد',
        description: 'سن را به سال، ماه و روز ببینید.',
      },
      {
        href: '/date-tools/date-difference',
        label: 'فاصله بین دو تاریخ',
        description: 'تعداد روزها و هفته‌های بین دو روز را حساب کنید.',
      },
    ],
  },
};

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function DateConverterRoute() {
  return (
    <ToolPageShell tool={tool} showCategoryLink={false}>
      <DateConverterPage />
      <details className="text-sm leading-7 text-(--text-secondary)">
        <summary className="cursor-pointer font-semibold text-(--text-primary)">
          روش محاسبه و محدودهٔ تبدیل تاریخ
        </summary>
        <p className="mt-2">
          محاسبه از روز نوروز شروع می‌شود. برای نمونه، ۱۰ فروردین ۱۴۰۳ نُه روز بعد از ۲۰ مارس ۲۰۲۴
          است و به ۲۹ مارس می‌رسد. شش ماه اول هر کدام ۳۱ روز دارند و اسفند فقط در سال کبیسه ۳۰ روز
          دارد.
        </p>
        <p className="mt-2">
          این مبدل برای سال‌های ۱ تا ۳۱۷۷ شمسی از روش محاسباتی{' '}
          <a
            className="text-primary underline"
            href="https://www.astro.uni.torun.pl/~kb/Papers/EMP/PersianC-EMP.htm"
          >
            بورکوفسکی
          </a>{' '}
          و تقویم میلادی تعمیم‌یافته استفاده می‌کند. برای تاریخ‌های دورِ گذشته و آینده، نتیجه ممکن
          است با تقویم رسمی یا محاسبهٔ مرورگر یک روز اختلاف داشته باشد.
        </p>
      </details>
    </ToolPageShell>
  );
}
