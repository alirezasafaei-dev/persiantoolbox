import Link from 'next/link';
import dynamic from 'next/dynamic';
import { connection } from 'next/server';
import { tehranToday } from '@/features/date-tools/days-until';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const InteractiveCalendar = dynamic(() =>
  import('@/components/features/date-tools/PersianCalendar').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/date-tools/persian-calendar');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default async function PersianCalendarRoute() {
  await connection();
  return (
    <ToolPageShell tool={tool}>
      <InteractiveCalendar initialDate={tehranToday()} />
      <p className="text-sm leading-7 text-(--text-secondary)">
        برای پیدا کردن معادل یک تاریخ، از ابزار{' '}
        <Link
          href="/date-tools/shamsi-gregorian"
          className="font-semibold text-(--color-info) underline underline-offset-4"
        >
          تبدیل تاریخ شمسی و میلادی
        </Link>{' '}
        استفاده کنید. برای دیدن روزهای مانده تا پایان سال یا یک تاریخ دلخواه،{' '}
        <Link
          href="/date-tools/days-until"
          className="font-semibold text-(--color-info) underline underline-offset-4"
        >
          روزشمار آنلاین
        </Link>{' '}
        را باز کنید.
      </p>
    </ToolPageShell>
  );
}
