import dynamic from 'next/dynamic';
import Link from 'next/link';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const AddressFaToEnTool = dynamic(
  () =>
    import('@/components/features/text-tools/AddressFaToEnTool').then((module) => module.default),
  {
    loading: () => (
      <div className="flex flex-col gap-6 animate-pulse" aria-label="در حال آماده‌سازی تبدیل آدرس">
        <div className="h-8 w-48 rounded-lg bg-(--surface-2)" />
        <div className="h-64 rounded-lg bg-(--surface-2)" />
      </div>
    ),
  },
);

const tool = getToolByPathOrThrow('/text-tools/address-fa-to-en');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: tool.keywords,
  path: tool.path,
});

export default function AddressFaToEnRoute() {
  return (
    <ToolPageShell tool={tool}>
      <h1 className="text-2xl font-bold text-(--text-primary)">تبدیل آدرس فارسی به انگلیسی</h1>
      <AddressFaToEnTool />
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-(--text-primary)">نمونه تبدیل آدرس به انگلیسی</h2>
        <p className="text-(--text-secondary)">
          برای استان و شهر «تهران»، در کادر خیابان «خیابان ولیعصر» و برای پلاک «۱۲» را وارد کنید.
        </p>
        <p dir="ltr" lang="en" className="text-start text-(--text-primary)">
          Street Valiasr, No. 12, Tehran, Tehran, Iran
        </p>
        <Link
          href="/blog/2026-06-27-address-converter-guide"
          className="inline-block text-sm font-semibold text-primary underline underline-offset-4"
        >
          راهنمای نوشتن آدرس برای فرم‌ها و ارسال پستی
        </Link>
      </section>
    </ToolPageShell>
  );
}
