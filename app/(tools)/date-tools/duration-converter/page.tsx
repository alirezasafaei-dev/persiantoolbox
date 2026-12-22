import Link from 'next/link';
import DurationConverter from '@/components/features/date-tools/DurationConverter';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const tool = getToolByPathOrThrow('/date-tools/duration-converter');
const link = 'font-semibold text-(--color-info) underline underline-offset-4';

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function DurationConverterRoute() {
  return (
    <ToolPageShell tool={tool}>
      <div className="space-y-4">
        <h1 className="text-xl! leading-relaxed! text-(--text-primary) md:text-3xl!">
          تبدیل واحد زمان
        </h1>
        <DurationConverter />
        <section className="space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-1) p-5 text-sm leading-7 text-(--text-secondary)">
          <h2 className="text-lg! text-(--text-primary)">۵۲ هفته چند سال است؟</h2>
          <p>
            ۵۲ هفته دقیقاً ۳۶۴ روز است. برای رسیدن به یک سال ۳۶۵ روزه یک روز و برای رسیدن به یک سال
            ۳۶۶ روزه دو روز دیگر لازم است. برای تبدیل هفته به سال، تعداد هفته‌ها را در ۷ ضرب و حاصل
            را بر تعداد روزهای سال انتخابی تقسیم کنید.
          </p>
          <dl className="grid gap-3 md:grid-cols-3">
            {[
              ['۱۰۰ هفته', '۷۰۰ روز'],
              ['۱۵ روز', '۲ هفته و ۱ روز'],
              ['۱٫۵ ساعت', '۹۰ دقیقه'],
            ].map(([amount, answer]) => (
              <div key={amount} className="rounded-xl bg-(--surface-2) px-4 py-2">
                <dt>{amount}</dt>
                <dd className="font-semibold text-(--text-primary)">{answer}</dd>
              </div>
            ))}
          </dl>
          <h2 className="pt-2 text-lg! text-(--text-primary)">تفاوت ماه میانگین با ماه تقویمی</h2>
          <p>
            در یک چرخهٔ ۴۰۰ سالهٔ میلادی، ۹۷ سال کبیسه وجود دارد. بنابراین میانگین هر سال ۳۶۵٫۲۴۲۵
            روز و هر ماه یک‌دوازدهم آن، یعنی ۳۰٫۴۳۶۸۷۵ روز یا ۴٫۳۴۸۱۲۵ هفته است. اگر سال عادی یا
            کبیسه را انتخاب کنید، طول ماه را از تقسیم ۳۶۵ یا ۳۶۶ بر ۱۲ به دست می‌آوریم.
          </p>
          <p>
            مثلاً از اول فروردین تا اول اردیبهشت ۳۱ روز فاصله است. برای چنین بازه‌ای از{' '}
            <Link className={link} href="/date-tools/date-difference">
              محاسبهٔ فاصلهٔ دو تاریخ
            </Link>{' '}
            استفاده کنید. اگر مبدأ امروز است،{' '}
            <Link className={link} href="/date-tools/days-until">
              روزشمار تا تاریخ دلخواه
            </Link>{' '}
            روزهای باقی‌مانده را نشان می‌دهد.
          </p>
          <p>
            اینجا هر روز ۲۴ ساعت، هر ساعت ۶۰ دقیقه و هر دقیقه ۶۰ ثانیه است. تغییر ساعت محلی در
            محاسبه وارد نمی‌شود. مبنا را در{' '}
            <a
              className={link}
              href="https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-5-units-outside-si"
            >
              جدول واحدهای زمان مؤسسهٔ ملی استاندارد و فناوری آمریکا
            </a>{' '}
            و{' '}
            <a className={link} href="https://aa.usno.navy.mil/faq/leap_years">
              توضیح رصدخانهٔ نیروی دریایی آمریکا دربارهٔ سال کبیسه
            </a>{' '}
            بخوانید.
          </p>
        </section>
      </div>
    </ToolPageShell>
  );
}
