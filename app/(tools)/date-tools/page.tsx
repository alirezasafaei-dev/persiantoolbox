import dynamic from 'next/dynamic';
import Link from 'next/link';
import ToolSeoContent from '@/components/seo/ToolSeoContent';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import CategoryGuideSection from '@/components/ui/CategoryGuideSection';
import { buildMetadata, siteUrl } from '@/lib/seo';
import { getCategoryContent, getToolByPathOrThrow } from '@/lib/tools-registry';

const DynamicDateToolsPage = dynamic(() =>
  import('@/components/features/date-tools/DateToolsPage').then((module) => module.default),
);

const tool = getToolByPathOrThrow('/date-tools');
const categoryContent = getCategoryContent('date-tools');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  keywords: categoryContent?.keywords ?? tool.keywords,
  path: tool.path,
});

export default function DateToolsRoute() {
  return (
    <div className="space-y-10">
      <BreadcrumbSchema
        items={[
          { name: 'خانه', url: siteUrl },
          { name: 'ابزارهای تاریخ', url: `${siteUrl}/date-tools` },
        ]}
      />
      <div className="max-w-6xl mx-auto px-4 pt-4">
        <Link
          href="/tools"
          className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-(--color-primary-hover) transition-colors"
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
          بازگشت به همه ابزارها
        </Link>
      </div>
      <DynamicDateToolsPage />
      {categoryContent ? (
        // ToolSeoContent renders these same questions alongside their FAQPage data.
        <CategoryGuideSection
          categoryContent={{ ...categoryContent, faq: [] }}
          guideTitle="راهنمای موضوعی تاریخ"
        />
      ) : null}
      <ToolSeoContent tool={tool} />
    </div>
  );
}
