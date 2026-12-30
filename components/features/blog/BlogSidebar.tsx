import { blogPostPath } from '@/lib/blog-path';
import Link from 'next/link';
import {
  getAllCategories,
  getTagsWithCount,
  getAllPosts,
  getRecommendedPosts,
  normalizeCategoryLabel,
  getCategoryRoute,
} from '@/lib/blog';
import { getIndexableTools } from '@/lib/tools-registry';
import { tagToToolMap } from '@/components/features/blog/BlogToolCTA';

const CATEGORY_ICONS: Record<string, string> = {
  مالی: '💰',
  آموزشی: '📘',
  متنی: '✍️',
  ابزارها: '🧰',
  ابزار: '🧰',
  تاریخ: '📅',
  شغلی: '💼',
  کسب‌وکار: '🏪',
  راهنما: '🔧',
  حقوقی: '⚖️',
  تصویر: '🖼️',
  امنیت: '🔒',
  نگارش: '📝',
  PDF: '📄',
  'حریم خصوصی': '🛡️',
};

type Props = {
  tags?: string[];
};

export default function BlogSidebar({ tags }: Props) {
  const categories = getAllCategories();
  const posts = getAllPosts();
  const totalPosts = posts.length;
  const totalWords = posts.reduce((sum, p) => sum + p.wordCount, 0);
  const tagsWithCount = getTagsWithCount().slice(0, 20);
  const recommendedPosts = getRecommendedPosts(5);

  const allTools = getIndexableTools().filter((t) => t.kind === 'tool');
  const matchedPaths = new Set<string>();

  if (tags && tags.length > 0) {
    for (const tag of tags) {
      const lowerTag = tag.toLowerCase();
      for (const [key, paths] of Object.entries(tagToToolMap)) {
        if (lowerTag.includes(key.toLowerCase()) || key.toLowerCase().includes(lowerTag)) {
          for (const p of paths) {
            matchedPaths.add(p);
          }
        }
      }
    }
  }

  const sidebarTools =
    matchedPaths.size > 0
      ? allTools.filter((t) => matchedPaths.has(t.path)).slice(0, 4)
      : allTools.slice(0, 4);

  const categoryGroups = new Map<
    string,
    { name: string; hrefCategory: string; count: number; icon: string }
  >();
  for (const cat of categories) {
    const label = normalizeCategoryLabel(cat);
    const count = posts.filter((p) => normalizeCategoryLabel(p.category) === label).length;
    if (!categoryGroups.has(label)) {
      categoryGroups.set(label, {
        name: label,
        hrefCategory: cat,
        count,
        icon: CATEGORY_ICONS[label] ?? '📄',
      });
    }
  }
  const sortedCategories = Array.from(categoryGroups.values()).sort((a, b) => b.count - a.count);

  return (
    <aside className="space-y-6">
      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
        <h3 className="mb-3 text-sm font-bold text-(--text-primary)">آمار بلاگ</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md bg-(--surface-2) p-3 text-center">
            <div className="text-lg font-black text-primary">{totalPosts}</div>
            <div className="text-[10px] text-(--text-muted)">مقاله</div>
          </div>
          <div className="rounded-md bg-(--surface-2) p-3 text-center">
            <div className="text-lg font-black text-primary">{Math.round(totalWords / 1000)}K</div>
            <div className="text-[10px] text-(--text-muted)">کلمه</div>
          </div>
          <div className="rounded-md bg-(--surface-2) p-3 text-center">
            <div className="text-lg font-black text-primary">{categories.length}</div>
            <div className="text-[10px] text-(--text-muted)">دسته‌بندی</div>
          </div>
          <div className="rounded-md bg-(--surface-2) p-3 text-center">
            <div className="text-lg font-black text-primary">{tagsWithCount.length}</div>
            <div className="text-[10px] text-(--text-muted)">موضوع</div>
          </div>
        </div>
      </div>

      {recommendedPosts.length > 0 && (
        <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
          <h3 className="mb-3 text-sm font-bold text-(--text-primary)">مقاله‌های پیشنهادی</h3>
          <ol className="space-y-3">
            {recommendedPosts.map((post, index) => (
              <li key={blogPostPath(post.slug)}>
                <Link
                  prefetch={false}
                  href={blogPostPath(post.slug)}
                  className="group flex gap-3 rounded-sm p-1 text-right transition-colors hover:bg-(--surface-2)"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-(--text-primary) group-hover:text-primary">
                      {post.title}
                    </span>
                    <span className="text-[10px] text-(--text-muted)">
                      {Math.ceil(post.wordCount / 200)} دقیقه مطالعه
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
        <h3 className="mb-3 text-sm font-bold text-(--text-primary)">دسته‌بندی‌ها</h3>
        <ul className="space-y-1">
          {sortedCategories.map((cat) => (
            <li key={cat.name}>
              <Link
                prefetch={false}
                href={getCategoryRoute(cat.hrefCategory)}
                className="flex items-center justify-between rounded-sm px-2 py-1.5 text-xs text-(--text-secondary) hover:bg-(--surface-2) hover:text-(--text-primary) transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true">{cat.icon}</span>
                  {cat.name}
                </span>
                <span className="rounded-full bg-(--surface-2) px-1.5 py-0.5 text-[10px] text-(--text-muted)">
                  {cat.count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
        <h3 className="mb-3 text-sm font-bold text-(--text-primary)">موضوعات پرتکرار</h3>
        <div className="flex flex-wrap gap-1.5">
          {tagsWithCount.map(({ tag, count }) => (
            <Link
              key={tag}
              prefetch={false}
              href={`/blog/tag/${tag}`}
              className="inline-flex items-center gap-1 rounded-full bg-(--surface-2) px-2 py-0.5 text-xs text-(--text-muted) transition-colors hover:bg-primary/10 hover:text-primary"
            >
              {tag}
              <span className="text-[10px] opacity-70">{count}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4 space-y-3">
        <h3 className="text-sm font-bold text-(--text-primary)">ابزارهای پیشنهادی</h3>
        <div className="space-y-2">
          {sidebarTools.map((tool) => (
            <Link
              key={tool.path}
              href={tool.path}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-(--text-secondary) hover:text-primary hover:bg-(--surface-2) transition-colors"
            >
              <span aria-hidden="true">→</span>
              {tool.title.split(' - ')[0]}
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}
