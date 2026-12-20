import Link from 'next/link';
import { connection } from 'next/server';
import DaysUntil from '@/components/features/date-tools/DaysUntil';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { tehranToday } from '@/features/date-tools/days-until';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const tool = getToolByPathOrThrow('/date-tools/days-until');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default async function DaysUntilRoute() {
  await connection();
  return (
    <ToolPageShell tool={tool}>
      <div className="space-y-4">
        <h1 className="text-xl! leading-relaxed! text-(--text-primary) sm:text-3xl!">
          تا تاریخ دلخواه چند روز مانده؟
        </h1>
        <DaysUntil initialDate={tehranToday()} />
        <section className="space-y-3 rounded-xl border border-(--border-light) bg-(--surface-1) p-5 text-sm leading-7 text-(--text-secondary)">
          <h2 className="text-lg! text-(--text-primary)">روزشمار چطور حساب می‌کند؟</h2>
          <p>
            تاریخ امروز را از تاریخ مقصد کم می‌کنیم. از ۱ تا ۱۱ فروردین، ۱۰ روز مانده است، یعنی یک
            هفته و سه روز. اگر امروز ۱۱ فروردین باشد، از ۱ فروردین ۱۰ روز گذشته است. وقتی هر دو
            تاریخ یکی باشند، فاصله صفر است.
          </p>
          <p>
            مبنا تغییر روز در نیمه‌شب تهران است. حتی یک دقیقه مانده به نیمه‌شب، فاصله تا فردا یک روز
            تقویمی است. جمعه‌ها و تعطیلات هم شمرده می‌شوند.
          </p>
          <p>
            اگر مبدأ امروز نیست، از{' '}
            <Link
              href="/date-tools/date-difference"
              className="font-semibold text-(--color-info) underline underline-offset-4"
            >
              محاسبهٔ فاصله بین دو تاریخ
            </Link>{' '}
            استفاده کنید. برای پیدا کردن تاریخ مقصد، روزهای ماه را در{' '}
            <Link
              href="/date-tools/persian-calendar"
              className="font-semibold text-(--color-info) underline underline-offset-4"
            >
              تقویم فارسی
            </Link>{' '}
            ببینید.
          </p>
          <p>
            برای تشخیص سال کبیسه و روز اول فروردین از روش محاسباتی{' '}
            <a
              href="https://github.com/jalaali/jalaali-js"
              className="font-semibold text-(--color-info) underline underline-offset-4"
            >
              بورکوفسکی
            </a>{' '}
            استفاده می‌کنیم. برای سال‌های دور، نتیجه ممکن است با تقویم دستگاه شما یک روز فرق داشته
            باشد.
          </p>
        </section>
      </div>
    </ToolPageShell>
  );
}
