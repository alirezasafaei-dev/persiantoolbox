import dynamic from 'next/dynamic';
import Link from 'next/link';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const NumberConverterPage = dynamic(() =>
  import('@/components/features/text-tools/NumberConverter').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/text-tools/number-converter');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function NumberConverterRoute() {
  return (
    <ToolPageShell tool={tool}>
      <NumberConverterPage />
      <Link
        prefetch={false}
        href="/blog/2026-06-18-number-converter-guide"
        className="inline-block text-sm font-semibold text-primary underline underline-offset-4"
      >
        راهنمای تبدیل رقم‌ها و حفظ صفرهای ابتدایی
      </Link>
    </ToolPageShell>
  );
}
