import Script from 'next/script';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const EventReminderPage = dynamic(() =>
  import('@/components/features/date-tools/EventReminder').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/date-tools/event-reminder');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function EventReminderRoute() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="event-reminder-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'روش ثبت رویداد در فهرست محلی',
            description: 'ثبت رویداد و مشاهده روزشمار محلی بدون اعلان',
            step: [
              {
                '@type': 'HowToStep',
                name: 'انتخاب تاریخ رویداد',
                text: 'عنوان و تاریخ شمسی یا میلادی رویداد را وارد کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'ذخیره و مشاهده روزشمار',
                text: 'رویداد را ذخیره کنید و شمارش روزها را هنگام باز کردن صفحه ببینید',
              },
            ],
            tool: {
              '@type': 'HowToTool',
              name: 'فهرست رویدادها و روزشمار',
              url: `${siteUrl}/date-tools/event-reminder`,
            },
          }),
        }}
      />
      <EventReminderPage />
    </ToolPageShell>
  );
}
