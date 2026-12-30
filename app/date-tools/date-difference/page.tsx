import Link from 'next/link';
import DateDifferencePage from '@/components/features/date-tools/DateDifference';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolWithMetadataOverride } from '@/lib/tool-metadata-overrides';

const baseTool = getToolWithMetadataOverride('/date-tools/date-difference');
const tool = {
  ...baseTool,
  content: {
    intro:
      'فاصلهٔ تقویمی و تعداد روزها با احتساب شروع و پایان را کنار هم ببینید. برای محاسبه تا امروز، کنار تاریخ پایان «امروز» را بزنید.',
    sections: [
      {
        heading: 'تفاوت عدد روز با ماه و سال تقریبی چیست؟',
        paragraphs: [
          'تعداد روز بر اساس فاصله واقعی دو تاریخ محاسبه می‌شود. معادل ماه و سال به دلیل تفاوت طول ماه‌ها و سال‌های کبیسه، برای مقایسه سریع به‌صورت تقریبی نمایش داده می‌شود.',
        ],
      },
    ],
    tips: [
      'ابتدا نوع تقویم شمسی یا میلادی را انتخاب کنید.',
      'برای سابقه کار و قرارداد، تاریخ شروع و پایان ثبت‌شده در سند را وارد کنید.',
      'در محاسبات رسمی، مبنای احتساب روز شروع یا پایان را با قرارداد یا مرجع مربوط تطبیق دهید.',
    ],
    faq: [
      {
        question: 'آیا ابزار از تاریخ شمسی پشتیبانی می‌کند؟',
        answer:
          'بله، می‌توانید تقویم شمسی را انتخاب کنید و هر دو تاریخ را به‌صورت سال، ماه و روز شمسی وارد کنید.',
      },
      {
        question: 'اگر تاریخ شروع و پایان یکی باشد، چند روز حساب می‌شود؟',
        answer:
          'فاصله صفر روز است. اگر هر دو سر بازه را حساب کنید، همان روز یک بار شمرده می‌شود. در هر بازه تعداد روزها با احتساب شروع و پایان برابر فاصلهٔ تقویمی به‌علاوهٔ یک است.',
      },
      {
        question: 'آیا اطلاعات تاریخ‌ها ذخیره می‌شود؟',
        answer: 'خیر، محاسبه در مرورگر انجام می‌شود و تاریخ‌های واردشده ارسال یا ذخیره نمی‌شوند.',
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

export default function DateDifferenceRoute() {
  return (
    <ToolPageShell tool={tool} showCategoryLink={false}>
      <div className="space-y-4">
        <h1 className="text-balance text-xl! leading-relaxed! text-(--text-primary) sm:text-3xl!">
          محاسبه فاصله بین دو تاریخ شمسی و میلادی
        </h1>
        <noscript>
          <p>
            برای محاسبه، جاوااسکریپت مرورگر را فعال کنید. روش محاسبه و مثال را در ادامه بخوانید.
          </p>
        </noscript>
        <div className="[@media(scripting:none)]:hidden">
          <DateDifferencePage />
        </div>
        <section className="space-y-3 rounded-lg border border-(--border-light) bg-(--surface-1) p-5 text-sm leading-7 text-(--text-secondary) md:p-6">
          <h2 className="text-lg! font-bold text-(--text-primary)">روز شروع را هم حساب کنیم؟</h2>
          <p>
            از ۱ تا ۱۱ فروردین، فاصلهٔ تقویمی ۱۰ روز است. برای شمارش روزهای حضور از اولین تا آخرین
            روز، یک روز به فاصله اضافه کنید. در این مثال، حاصل ۱۱ روز است.
          </p>
          <p>
            برای تبدیل فاصله به هفته، تعداد روزها را بر ۷ تقسیم کنید. خارج‌قسمت صحیح تعداد هفته‌های
            کامل است و باقی‌مانده تعداد روزهای اضافه. پس ۱۰ روز برابر با ۱ هفته و ۳ روز است. معادل
            ماه و سال تقریبی است.
          </p>
          <p>
            هیچ‌کدام از این دو شمارش، تعطیلات را از بازه کم نمی‌کند. برای ثبت مدت پروژه یا سابقهٔ
            همکاری، نمونه‌های{' '}
            <Link
              prefetch={false}
              href="/blog/calculate-date-difference-for-projects-and-hr"
              className="font-semibold text-primary underline underline-offset-4"
            >
              شمارش روزهای تقویمی و کاری
            </Link>{' '}
            را ببینید.
          </p>
        </section>
      </div>
    </ToolPageShell>
  );
}
