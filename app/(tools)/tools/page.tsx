import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import ToolsHubStructuredData from '@/components/seo/ToolsHubStructuredData';
import ToolTrustBlock from '@/components/ui/ToolTrustBlock';
import { buildMetadata } from '@/lib/seo';
import { getIndexableTools, getToolByPathOrThrow } from '@/lib/tools-registry';
import PageHero from '@/shared/ui/PageHero';

function ToolsDashboardFallback() {
  return (
    <div className="flex flex-col gap-6 animate-pulse" aria-label="در حال آماده‌سازی فهرست ابزارها">
      <div className="h-8 w-56 rounded-lg bg-(--surface-2)" />
      <div className="h-64 rounded-lg bg-(--surface-2)" />
    </div>
  );
}

const ToolsDashboardPage = dynamic(() =>
  import('@/components/features/tools-dashboard/ToolsDashboardPage').then(
    (module) => module.default,
  ),
);

const tool = getToolByPathOrThrow('/tools');
const toolsHubTitle = 'همه ابزارهای آنلاین رایگان فارسی';
const toolsHubDescription =
  'فهرست کامل ابزارهای آنلاین رایگان فارسی برای PDF، متن، تصویر، تاریخ، محاسبات مالی، اعتبارسنجی و اسناد؛ بدون نصب نرم‌افزار.';
const toolCount = getIndexableTools().filter((entry) => entry.kind === 'tool').length;

export const metadata = buildMetadata({
  title: 'ابزار آنلاین رایگان فارسی | PDF، متن، تصویر، تاریخ و محاسبه',
  description: toolsHubDescription,
  keywords: [
    'ابزار آنلاین رایگان',
    'ابزار فارسی',
    'ابزار PDF آنلاین',
    'ابزار متن فارسی',
    'تبدیل تاریخ',
    'محاسبه حقوق',
    'اعتبارسنجی کد ملی',
  ],
  path: tool.path,
});

const categoryLinks = [
  {
    href: '/pdf-tools',
    title: 'ابزارهای PDF',
    description: 'تبدیل، ویرایش، ادغام، تقسیم و امنیت PDF',
    icon: '📄',
  },
  {
    href: '/text-tools',
    title: 'ابزارهای متن فارسی',
    description: 'نرمال‌سازی، شمارش، تبدیل و پردازش متن',
    icon: '✍️',
  },
  {
    href: '/image-tools',
    title: 'ابزارهای تصویر',
    description: 'فشرده‌سازی، تغییر اندازه و ویرایش تصویر',
    icon: '🖼️',
  },
  {
    href: '/date-tools',
    title: 'ابزارهای تاریخ',
    description: 'تبدیل تاریخ، محاسبه سن و اختلاف دو تاریخ',
    icon: '📅',
  },
  {
    href: '/validation-tools',
    title: 'اعتبارسنجی ایرانی',
    description: 'کد ملی، کارت بانکی، شبا، موبایل و پلاک',
    icon: '✅',
  },
  {
    href: '/developers',
    title: 'ابزارهای توسعه‌دهندگان',
    description: 'API عمومی، OpenAPI، JSON و Base64',
    icon: '💻',
  },
];

export default function ToolsDashboardRoute() {
  return (
    <div className="space-y-12">
      <ToolsHubStructuredData title={toolsHubTitle} description={toolsHubDescription} />
      <div className="min-h-screen min-w-0 space-y-10 overflow-x-hidden">
        <PageHero
          title={toolsHubTitle}
          description="ابزارهای PDF، متن، تصویر، تاریخ، محاسبات مالی، اعتبارسنجی و اسناد؛ بدون نصب نرم‌افزار و با دسترسی مستقیم."
          gradient="primary"
          badges={[
            { text: `${toolCount} ابزار قابل استفاده`, color: 'primary' },
            { text: 'بدون ثبت‌نام اجباری', color: 'success' },
            { text: 'پردازش محلی در ابزارهای پشتیبانی‌شده', color: 'info' },
          ]}
        />
        <Suspense fallback={<ToolsDashboardFallback />}>
          <ToolsDashboardPage />
        </Suspense>
      </div>

      <section className="mx-auto max-w-6xl space-y-5 px-4">
        <div>
          <h2 className="text-2xl font-black text-(--text-primary)">
            دسترسی سریع به دسته‌های اصلی
          </h2>
          <p className="mt-2 text-sm leading-7 text-(--text-muted)">
            برای مشاهده راهنماها و ابزارهای مرتبط هر موضوع، وارد هاب تخصصی همان دسته شوید.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {categoryLinks.map((category) => (
            <Link
              key={category.href}
              href={category.href}
              className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 transition-all hover:-translate-y-1 hover:border-(--border-strong) hover:shadow-medium"
            >
              <span className="text-3xl" aria-hidden="true">
                {category.icon}
              </span>
              <h3 className="mt-3 text-lg font-black text-(--text-primary)">{category.title}</h3>
              <p className="mt-2 text-sm leading-7 text-(--text-muted)">{category.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4">
        <ToolTrustBlock
          category={{ id: 'all-tools', name: 'همه ابزارهای آنلاین', path: '/tools' }}
          compact
        />
      </div>
    </div>
  );
}
