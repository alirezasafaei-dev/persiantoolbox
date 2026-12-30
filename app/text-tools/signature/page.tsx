import type { Metadata } from 'next';
import Link from 'next/link';
import SignatureTool from '@/components/features/text-tools/SignatureTool';
import ToolStructuredData from '@/components/seo/ToolStructuredData';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import SiteShell from '@/components/ui/SiteShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const tool = getToolByPathOrThrow('/text-tools/signature');

export const metadata: Metadata = buildMetadata({
  title: 'ابزار امضای آنلاین رایگان - جعبه ابزار فارسی',
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default function SignaturePage() {
  return (
    <SiteShell containerClassName="py-6">
      <ToolStructuredData tool={tool} />
      <div className="mx-auto max-w-3xl space-y-5">
        <Breadcrumbs
          items={[
            { label: 'ابزارهای متنی', href: '/text-tools' },
            { label: 'امضای آنلاین رایگان', current: true },
          ]}
        />
        <header className="space-y-2">
          <h1 className="text-2xl! text-(--text-primary) md:text-3xl!">امضای آنلاین</h1>
          <p className="text-sm leading-7 text-(--text-secondary)">
            امضای دست‌نویس خود را رایگان بکشید و تصویر آن را با پس‌زمینهٔ شفاف یا سفید به‌صورت PNG
            بگیرید.
          </p>
          <p id="signature-privacy" className="text-sm leading-7 text-(--text-muted)">
            رسم و ساخت تصویر در مرورگر انجام می‌شود. برای این کار تصویر امضا به سرور ارسال نمی‌شود.
          </p>
        </header>
        <noscript>
          <p>برای رسم و دانلود تصویر، جاوااسکریپت مرورگر را فعال کنید.</p>
        </noscript>
        <SignatureTool />
        <section
          className="space-y-4 rounded-xl border border-(--border-light) bg-(--surface-1) p-5 text-sm leading-7 text-(--text-secondary)"
          aria-labelledby="signature-format"
        >
          <h2 className="text-lg! text-(--text-primary)" id="signature-format">
            برای گذاشتن امضا در Word کدام فایل را بگیرم؟
          </h2>
          <p>
            اگر امضا روی سربرگ رنگی یا خط امضا قرار می‌گیرد، PNG شفاف را بگیرید تا طرح زیر آن دیده
            شود. اگر کادر سفید می‌خواهید، PNG سفید را انتخاب کنید. در Word از بخش درج تصویر (
            <bdi dir="ltr">Insert → Pictures</bdi>) فایل را انتخاب کنید.
          </p>
          <p>
            برای کوچک شدن فضای خالی دور نوشته، «حذف حاشیهٔ خالی» را پیش از دانلود فعال کنید.
            خانه‌های شطرنجی پیش‌نمایش فقط برای دیدن قسمت‌های شفاف‌اند و در فایل ذخیره نمی‌شوند.
          </p>
          <p>
            این فایل یک تصویر است. امضای دیجیتال مبتنی بر گواهی ایجاد نمی‌کند و هویت امضاکننده یا
            تغییرات سند را بررسی نمی‌کند.
          </p>
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-(--color-info) underline underline-offset-4"
            prefetch={false}
            href="/blog/2026-06-12-signature-tool-guide"
          >
            راهنمای درج تصویر امضا در Word و بررسی پس‌زمینه
          </Link>
        </section>
      </div>
    </SiteShell>
  );
}
