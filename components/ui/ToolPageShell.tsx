import type { ReactNode } from 'react';
import Link from 'next/link';
import type { ToolEntry } from '@/lib/tools-registry';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import ToolTrustBlock from '@/components/ui/ToolTrustBlock';
import RelatedTools from '@/components/ui/RelatedTools';
import SiteAdBanner from '@/components/ui/SiteAdBanner';
import { PortfolioCTA } from '@/shared/cross-site/PortfolioCTA';
import ToolBlogCTA from '@/components/features/tools/ToolBlogCTA';
import ToolSeoContent from '@/components/seo/ToolSeoContent';
import ToolStructuredData from '@/components/seo/ToolStructuredData';
import ToolUsageIndicator from '@/components/ui/ToolUsageIndicator';
import UsageWarning from '@/components/ui/UsageWarning';
import ToolEmbedCode from '@/components/ui/ToolEmbedCode';
import ShareResult from '@/components/ui/ShareResult';
import { isFeatureEnabled } from '@/lib/features/availability';

const tierLabels: Record<string, string> = {
  'Local-Processing': 'پردازش محلی',
  'Offline-Guaranteed': 'پردازش محلی در مرورگر',
  Hybrid: 'ترکیب محلی و آنلاین',
};
const defaultTierLabel = 'نیازمند ارتباط شبکه';

type Props = {
  tool: ToolEntry;
  children: ReactNode;
  showBreadcrumbs?: boolean;
};

export default function ToolPageShell({ tool, children, showBreadcrumbs = true }: Props) {
  const breadcrumbs = [
    { label: 'خانه', href: '/' },
    ...(tool.category ? [{ label: tool.category.name, href: tool.category.path }] : []),
    { label: tool.title.replace(' - جعبه ابزار فارسی', ''), current: true },
  ];

  return (
    <div className="space-y-10">
      <ToolStructuredData tool={tool} />

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-4 md:py-8">
        {showBreadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        {tool.category ? (
          <Link
            href={tool.category.path}
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-(--color-primary-hover)"
          >
            <svg
              className="h-4 w-4 rotate-180"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            بازگشت به {tool.category.name}
          </Link>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--text-muted)">
          <span className="text-success" aria-hidden="true">
            🔒
          </span>
          <span>{tierLabels[tool.tier] ?? defaultTierLabel}</span>
          <span className="mx-1" aria-hidden="true">
            ·
          </span>
          <span>بدون ثبت‌نام اجباری</span>
          <span className="mx-1" aria-hidden="true">
            ·
          </span>
          <Link
            href="/trust"
            className="text-primary transition-colors hover:text-(--color-primary-hover)"
          >
            شفافیت فنی
          </Link>
        </div>

        <ToolUsageIndicator toolId={tool.id} />
        {children}
        <UsageWarning />

        {isFeatureEnabled('ads') && <SiteAdBanner placement="tool-after-content" />}

        <div className="flex items-center gap-3">
          <span className="text-sm text-(--text-muted)">اشتراک‌گذاری:</span>
          <ShareResult
            title={tool.title.replace(' - جعبه ابزار فارسی', '')}
            text={`ابزار ${tool.title.replace(' - جعبه ابزار فارسی', '')} در جعبه ابزار فارسی`}
          />
        </div>
        <ToolEmbedCode tool={tool} />
      </div>

      <div className="mx-auto max-w-4xl space-y-10 px-4">
        {tool.category ? <ToolTrustBlock category={tool.category} toolId={tool.id} /> : null}
        {tool.category ? <RelatedTools currentPath={tool.path} category={tool.category} /> : null}
        <ToolBlogCTA tags={tool.keywords ?? []} />
        <PortfolioCTA variant="tool-result" toolId={tool.id} />
        <ToolSeoContent tool={tool} />
      </div>
    </div>
  );
}
