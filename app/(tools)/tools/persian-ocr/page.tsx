import dynamic from 'next/dynamic';
import { getCspNonce } from '@/lib/csp';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import ToolPageShell from '@/components/ui/ToolPageShell';

const PersianOcr = dynamic(() =>
  import('@/components/features/pdf-tools/PersianOcr').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/tools/persian-ocr');

export const metadata = buildMetadata({
  title: 'استخراج متن از عکس آنلاین رایگان | OCR فارسی',
  description:
    'متن فارسی و انگلیسی را از عکس و تصویر آنلاین استخراج کنید. OCR فارسی رایگان در مرورگر اجرا می‌شود؛ بدون آپلود فایل به سرور و بدون ثبت‌نام.',
  keywords: [...(tool.keywords ?? []), 'استخراج متن از عکس آنلاین', 'تبدیل عکس به متن'],
  path: tool.path,
});

export default async function PersianOcrRoute() {
  const nonce = await getCspNonce();
  return (
    <ToolPageShell tool={tool}>
      <script
        id="persian-ocr-howto"
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: 'نحوه استخراج متن فارسی از تصویر',
            description: 'راهنمای گام به گام استخراج خودکار متن فارسی و انگلیسی از تصاویر',
            step: [
              {
                '@type': 'HowToStep',
                name: 'تصویر را انتخاب کنید',
                text: 'تصویر را از دستگاه انتخاب کنید. ابزار فارسی و انگلیسی را هم‌زمان در مرورگر می‌خواند.',
              },
              {
                '@type': 'HowToStep',
                name: 'استخراج متن را شروع کنید',
                text: 'دکمه استخراج را بزنید و منتظر پردازش بمانید',
              },
              {
                '@type': 'HowToStep',
                name: 'متن استخراج شده را کپی کنید',
                text: 'متن استخراج شده از تصویر را کپی و استفاده کنید',
              },
            ],
          }).replace(/</g, '\\u003c'),
        }}
      />
      <PersianOcr />
    </ToolPageShell>
  );
}
