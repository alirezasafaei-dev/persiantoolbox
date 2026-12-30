'use client';

import { getIndexableTools, getCategories } from '@/lib/tools-registry';
import { getCategoryLandingPath } from '@/lib/category-catalog';
import { searchTools } from '@/lib/tool-search';
import Link from 'next/link';
import { useMemo } from 'react';
import { useToolSearchQuery } from '@/shared/hooks/useToolSearchQuery';

const categoryIcons: Record<string, string> = {
  'pdf-tools': '📄',
  'image-tools': '🖼️',
  'finance-tools': '💰',
  'date-tools': '📅',
  'text-tools': '✏️',
  'validation-tools': '🔐',
  'contract-tools': '📋',
  'business-tools': '💼',
  'career-tools': '🎯',
  'writing-tools': '✍️',
};

export default function SearchContent() {
  const { query: searchQuery, setQuery: setSearchQuery, inputRef } = useToolSearchQuery();
  const indexableTools = useMemo(() => getIndexableTools(), []);
  const categories = useMemo(() => getCategories(), []);

  const filteredTools = useMemo(() => {
    if (!searchQuery.trim()) {
      return [];
    }

    return searchTools(indexableTools, searchQuery);
  }, [searchQuery, indexableTools]);

  const popularByCategory = useMemo(() => {
    return categories
      .map((cat) => ({
        ...cat,
        tools: indexableTools
          .filter((t) => t.kind === 'tool' && t.category?.id === cat.id)
          .slice(0, 3),
      }))
      .filter((cat) => cat.tools.length > 0);
  }, [categories, indexableTools]);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-(--text-primary)">جستجوی ابزارها</h1>
          <kbd className="hidden sm:inline-flex items-center gap-1 rounded-md border border-(--border-light) bg-(--surface-2) px-2 py-1 text-xs text-(--text-muted)">
            <span className="text-[10px]">Ctrl</span>
            <span>+</span>
            <span className="text-[10px]">K</span>
          </kbd>
        </div>
        <p className="text-(--text-secondary)">
          نام ابزار، دسته‌بندی یا عملکرد مورد نظرتان را تایپ کنید
        </p>
      </div>

      <div className="relative space-y-4">
        <div className="relative">
          <svg
            className="absolute inset-e-4 top-1/2 h-5 w-5 -translate-y-1/2 text-(--text-muted)"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            aria-label="جستجوی ابزارها"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="چه ابزاری نیاز دارید؟ تایپ کنید... (مثال: محاسبه حقوق، PDF، OCR)"
            className="w-full rounded-md border border-(--border-light) bg-(--surface-1) ps-12 pe-4 py-3.5 text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--border-strong) focus:outline-hidden focus:ring-2 focus:ring-primary transition-colors"
            ref={inputRef}
            id="search-input"
            autoComplete="off"
            aria-describedby="search-hint"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-s-4 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-primary) transition-colors"
              aria-label="پاک کردن جستجو"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          ) : null}
        </div>
        <p id="search-hint" className="sr-only">
          نام ابزار، دسته‌بندی یا عملکرد مورد نظرتان را جستجو کنید
        </p>
      </div>

      {searchQuery && filteredTools.length === 0 ? (
        <div
          className="rounded-md border border-(--border-light) bg-(--surface-1) px-6 py-8 text-center"
          role="status"
        >
          <p className="text-(--text-secondary) wrap-anywhere">
            نتیجه‌ای برای «{searchQuery}» پیدا نشد
          </p>
          <p className="mt-2 text-sm text-(--text-muted)">
            عبارت دیگری بنویسید یا{' '}
            <Link prefetch={false} href="/topics" className="text-primary underline">
              دسته‌بندی ابزارها
            </Link>{' '}
            را ببینید.
          </p>
        </div>
      ) : null}

      {!searchQuery && (
        <div className="space-y-8">
          <section aria-label="جستجوهای پرجستجو" className="space-y-3">
            <h2 className="text-lg font-bold text-(--text-primary)">جستجوهای پرجستجو</h2>
            <div className="flex flex-wrap gap-2">
              {[
                'محاسبه وام',
                'تبدیل تاریخ',
                'محاسبه حقوق',
                'فشرده‌سازی PDF',
                'تبدیل اعداد',
                'شمارش کلمات',
                'اعتبارسنجی کد ملی',
                'تولید رمز عبور',
              ].map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setSearchQuery(term)}
                  className="rounded-full border border-(--border-light) bg-(--surface-1) px-3 py-1.5 text-xs font-medium text-(--text-secondary) transition-all hover:border-primary hover:text-primary"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>

          <section aria-label="ابزارهای محبوب" className="space-y-4">
            <h2 className="text-lg font-bold text-(--text-primary)">ابزارهای محبوب</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {indexableTools.slice(0, 6).map((tool) => (
                <Link
                  key={tool.path}
                  prefetch={false}
                  href={tool.path}
                  className="group rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)] transition-all"
                >
                  <div className="text-sm font-bold text-(--text-primary) group-hover:text-primary transition-colors">
                    {tool.title.replace(' - جعبه ابزار فارسی', '')}
                  </div>
                  <div className="mt-1 text-xs text-(--text-muted)">
                    {tool.category?.name ?? (tool.kind === 'hub' ? 'بخش تخصصی' : 'ابزار')}
                  </div>
                  <div className="mt-2 line-clamp-2 text-xs text-(--text-secondary)">
                    {tool.description}
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section aria-label="ابزارها بر اساس دسته‌بندی" className="space-y-6">
            <h2 className="text-lg font-bold text-(--text-primary)">ابزارها بر اساس دسته‌بندی</h2>
            {popularByCategory.map((cat) => (
              <div key={cat.id} className="space-y-3">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true">{categoryIcons[cat.id] ?? '🔧'}</span>
                  <Link
                    prefetch={false}
                    href={getCategoryLandingPath(cat.id)}
                    className="text-sm font-bold text-primary hover:underline"
                  >
                    {cat.name}
                  </Link>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {cat.tools.map((tool) => (
                    <Link
                      key={tool.path}
                      prefetch={false}
                      href={tool.path}
                      className="group rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)] transition-all"
                    >
                      <div className="text-sm font-bold text-(--text-primary) group-hover:text-primary transition-colors">
                        {tool.title.replace(' - جعبه ابزار فارسی', '')}
                      </div>
                      <div className="mt-2 line-clamp-2 text-xs text-(--text-secondary)">
                        {tool.description}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {filteredTools.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-(--text-muted)" role="status" aria-live="polite">
            {filteredTools.length} ابزار پیدا شد
          </p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredTools.map((tool) => (
              <Link
                key={tool.path}
                prefetch={false}
                href={tool.path}
                className="group rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)] transition-all"
              >
                <div className="text-sm font-bold text-(--text-primary) group-hover:text-primary transition-colors">
                  {tool.title.replace(' - جعبه ابزار فارسی', '')}
                </div>
                <div className="mt-1 text-xs text-(--text-muted)">
                  {tool.category?.name ?? (tool.kind === 'hub' ? 'بخش تخصصی' : 'ابزار')}
                </div>
                <div className="mt-2 line-clamp-2 text-xs text-(--text-secondary)">
                  {tool.description}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
