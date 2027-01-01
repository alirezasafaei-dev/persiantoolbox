'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { useToolSearchQuery } from '@/shared/hooks/useToolSearchQuery';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, EmptyState } from '@/components/ui';
import { getCategories, getIndexableTools, getToolByPathOrThrow } from '@/lib/tools-registry';
import { imageCompression, specialistNavItems } from '@/lib/navigation';
import { searchTools } from '@/lib/tool-search';

const specialistEntries = specialistNavItems.map((item) => getToolByPathOrThrow(item.href));

const compressorSearchEntry = {
  ...getToolByPathOrThrow('/image-tools'),
  title: imageCompression.title,
  description: imageCompression.description,
  path: imageCompression.path,
  keywords: ['کاهش حجم عکس', 'فشرده سازی عکس', 'فشرده‌سازی تصویر', 'image compression'],
};

const iconByCategory: Record<string, string> = {
  'pdf-tools': '📄',
  'image-tools': '🖼️',
  'date-tools': '📅',
  'text-tools': '✍️',
  'finance-tools': '💰',
  'validation-tools': '✅',
  'contract-tools': '📑',
  'business-tools': '💼',
  'career-tools': '🎯',
  'writing-tools': '📝',
  'seo-tools': '🔎',
};

const allTools = getIndexableTools().filter((tool) => tool.kind === 'tool');

const categoryOptions = [
  { id: 'all', name: 'همه ابزارها', icon: '🧰' },
  ...getCategories()
    .filter((category) => allTools.some((tool) => tool.category?.id === category.id))
    .map((category) => ({
      id: category.id,
      name: category.name,
      icon: iconByCategory[category.id] ?? '🛠️',
    })),
];

// A second Back action can reach the browser before the router has committed
// the previous transition. Read the actual address on each traversal.
const categoryChanged = 'pt-tools-category-changed';

function subscribeToCategory(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener('pageshow', onChange);
  window.addEventListener(categoryChanged, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener('pageshow', onChange);
    window.removeEventListener(categoryChanged, onChange);
  };
}

function browserCategory() {
  return new URLSearchParams(window.location.search).get('category');
}

export default function ToolsDashboardPage() {
  const searchParams = useSearchParams();
  const requested = useSyncExternalStore(subscribeToCategory, browserCategory, () =>
    searchParams.get('category'),
  );
  const selectedCategory = categoryOptions.find((item) => item.id === requested)?.id ?? 'all';
  function setSelectedCategory(id: string) {
    const url = new URL(window.location.href);
    if (id === 'all') {
      url.searchParams.delete('category');
    } else {
      url.searchParams.set('category', id);
    }
    if (url.href !== window.location.href) {
      window.history.pushState(null, '', url.pathname + url.search + url.hash);
      window.dispatchEvent(new Event(categoryChanged));
    }
  }

  const { query, setQuery, inputRef } = useToolSearchQuery();
  const showCompressor =
    (selectedCategory === 'all' || selectedCategory === 'image-tools') &&
    (!query.trim() || searchTools([compressorSearchEntry], query).length > 0);
  const filteredSpecialists = useMemo(() => {
    if (selectedCategory !== 'all') {
      return [];
    }
    return query.trim() ? searchTools(specialistEntries, query) : specialistEntries;
  }, [query, selectedCategory]);

  const filteredTools = useMemo(() => {
    const tools =
      selectedCategory === 'all'
        ? allTools
        : allTools.filter((tool) => tool.category?.id === selectedCategory);
    const matches = query.trim() ? searchTools(tools, query, tools.length) : tools;
    return matches.map((tool) => ({
      ...tool,
      title: tool.title.replace(' - جعبه ابزار فارسی', ''),
      categoryName: tool.category?.name ?? 'سایر ابزارها',
      icon: iconByCategory[tool.category?.id ?? ''] ?? '🛠️',
    }));
  }, [query, selectedCategory]);

  return (
    <div className="min-w-0 space-y-10 overflow-x-hidden">
      <section className="min-w-0 rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
        <label
          htmlFor="tools-search"
          className="mb-2 block text-sm font-bold text-(--text-primary)"
        >
          جست‌وجوی ابزار
        </label>
        <input
          ref={inputRef}
          id="tools-search"
          autoComplete="off"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="مثلاً PDF، محاسبه حقوق، تبدیل تاریخ یا کد ملی"
          className="min-w-0 w-full rounded-md border border-(--border-light) bg-(--surface-2) px-4 py-3 text-(--text-primary) outline-hidden transition-colors placeholder:text-(--text-muted) focus:border-primary"
        />
        <p className="mt-2 text-xs text-(--text-muted) max-sm:min-h-8" aria-live="polite">
          {filteredSpecialists.length > 0 && `${filteredSpecialists.length} بخش تخصصی و `}
          {filteredTools.length} صفحه ابزار
          {showCompressor ? ' و یک ابزار در صفحه دسته تصویر' : null} نمایش داده می‌شود.
        </p>
      </section>

      <nav
        aria-label="دسته‌بندی ابزارها"
        className="grid min-w-0 max-w-full grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4"
      >
        {categoryOptions.map((category) => (
          <button
            type="button"
            key={category.id}
            onClick={() => setSelectedCategory(category.id)}
            aria-pressed={selectedCategory === category.id}
            className={`min-w-0 max-w-full wrap-break-word rounded-2xl px-2 py-2 text-sm font-semibold whitespace-normal transition-colors duration-(--motion-fast) max-md:min-h-15 md:rounded-full md:px-4 ${
              selectedCategory === category.id
                ? 'bg-primary text-(--text-inverted) shadow-medium'
                : 'border border-(--border-light) bg-(--surface-1) text-(--text-primary) hover:bg-(--bg-subtle)'
            }`}
          >
            <span className="ms-2" aria-hidden="true">
              {category.icon}
            </span>
            {category.name}
          </button>
        ))}
      </nav>

      {showCompressor ? (
        <Link
          href={imageCompression.path}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--border-light) bg-(--surface-1) px-4 py-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          {imageCompression.title} در ابزارهای تصویر
        </Link>
      ) : null}

      {filteredSpecialists.length > 0 && (
        <section aria-label="بخش‌های تخصصی" className="space-y-4">
          <h2 className="text-xl font-bold text-(--text-primary)">بخش‌های تخصصی</h2>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {filteredSpecialists.map((entry) => (
              <Link
                key={entry.path}
                href={entry.path}
                prefetch={false}
                className="min-w-0 rounded-lg border border-(--border-light) bg-(--surface-1) p-5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              >
                <h3 className="text-lg font-bold text-primary">{entry.title}</h3>
                <p className="mt-2 text-sm leading-7 text-(--text-muted)">{entry.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {filteredTools.length > 0 && (
        <section
          aria-label="فهرست ابزارها"
          className="grid min-w-0 gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filteredTools.map((tool) => (
            <Card
              key={tool.id}
              className="group min-w-0 h-full transition-all duration-(--motion-medium) hover:-translate-y-1 hover:shadow-strong"
            >
              <Link
                prefetch={false}
                href={tool.path}
                className="flex min-w-0 h-full flex-col p-6"
                aria-label={`استفاده از ${tool.title}`}
              >
                <div className="mb-4 flex min-w-0 items-start justify-between gap-3">
                  <span className="shrink-0 text-3xl" aria-hidden="true">
                    {tool.icon}
                  </span>
                  <span className="min-w-0 wrap-break-word rounded-full bg-(--surface-2) px-2 py-1 text-[10px] font-semibold text-(--text-muted)">
                    {tool.categoryName}
                  </span>
                </div>
                <h2 className="wrap-break-word text-lg font-black text-(--text-primary) transition-colors group-hover:text-primary">
                  {tool.title}
                </h2>
                <p className="mt-2 min-w-0 flex-1 wrap-break-word text-sm leading-7 text-(--text-muted)">
                  {tool.description}
                </p>
                <span className="mt-4 inline-flex items-center text-sm font-bold text-primary">
                  بازکردن ابزار
                  <svg
                    className="me-2 h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 17l9.2-9.2M17 17V7H7"
                    />
                  </svg>
                </span>
              </Link>
            </Card>
          ))}
        </section>
      )}
      {!showCompressor && filteredTools.length === 0 && filteredSpecialists.length === 0 && (
        <div className="space-y-3 text-center">
          <EmptyState
            icon="🔍"
            title="ابزاری پیدا نشد"
            description="عبارت جست‌وجو یا دسته‌بندی را تغییر دهید."
            action={{
              label: 'پاک‌کردن فیلترها',
              onClick: () => {
                setQuery('');
                setSelectedCategory('all');
              },
            }}
          />
          <Link prefetch={false} href="/topics" className="text-primary underline">
            دسته‌بندی ابزارها
          </Link>
        </div>
      )}
    </div>
  );
}
