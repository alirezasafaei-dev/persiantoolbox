import ImageToPdfPage from '@/features/pdf-tools/convert/image-to-pdf';
import Script from 'next/script';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const tool = getToolByPathOrThrow('/pdf-tools/convert/image-to-pdf');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function ImageToPdfRoute() {
  return (
    <ToolPageShell tool={tool}>
      <Script
        id="howto-image-to-pdf"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه تبدیل تصویر به PDF',
            description: 'تبدیل تصاویر به فایل PDF',
            step: [
              {
                '@type': 'HowToStep',
                name: 'تصاویر را انتخاب کنید',
                text: 'تصاویر مورد نظر را انتخاب یا drag کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'ترتیب و تنظیمات',
                text: 'ترتیب تصاویر و تنظیمات صفحه را مشخص کنید',
              },
              {
                '@type': 'HowToStep',
                name: 'تبدیل و دانلود',
                text: 'فایل PDF نهایی را دانلود کنید',
              },
            ],
          }),
        }}
      />
      <ImageToPdfPage />
    </ToolPageShell>
  );
}
