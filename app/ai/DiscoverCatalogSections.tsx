import Link from 'next/link';
import type { CatalogCard } from '@/lib/ai/catalog-card';

export default function DiscoverCatalogSections({ cards }: { cards: readonly CatalogCard[] }) {
  const grouped = new Map<string, CatalogCard[]>();
  for (const card of cards) {
    const category = card.category.trim().replace(/\s+/gu, ' ').normalize('NFC');
    const group = grouped.get(category) ?? [];
    group.push(card);
    grouped.set(category, group);
  }
  const sections = [...grouped].map(([title, tools]) => ({
    title,
    tools,
    id: `category:${Buffer.from(title).toString('base64url')}`,
  }));

  return (
    <>
      {sections.length > 1 && (
        <nav aria-label="دسته‌های ابزار هوش مصنوعی">
          <ul className="flex flex-wrap gap-2">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a
                  className="inline-block rounded-full border border-(--border-light) px-4 py-2 text-sm text-primary hover:underline"
                  href={`#${id}`}
                >
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {sections.map(({ id, title, tools }) => (
        <section
          key={id}
          id={id}
          tabIndex={-1}
          aria-labelledby={`heading:${id}`}
          className="scroll-mt-24 space-y-3"
        >
          <h2 id={`heading:${id}`} className="text-xl font-black text-(--text-primary)">
            {title}
          </h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => (
              <article
                key={tool.id}
                id={tool.id}
                className="scroll-mt-24 space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-1) p-5"
              >
                <h3 className="text-lg font-black text-(--text-primary)">
                  <bdi>{tool.name}</bdi>
                </h3>
                <p className="text-sm leading-7 text-(--text-secondary)">{tool.description}</p>
                <p className="text-sm leading-7 text-(--text-secondary)">{tool.plan}</p>
                {tool.regionNote && tool.regionSource ? (
                  <p className="text-sm leading-7 text-(--text-secondary)">
                    {tool.regionNote}{' '}
                    <a className="text-primary underline" href={tool.regionSource}>
                      منبع دسترسی منطقه‌ای <bdi>{tool.name}</bdi>
                    </a>
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-4 text-sm">
                  <a className="text-primary underline" href={tool.url}>
                    ورود به <bdi>{tool.name}</bdi>
                  </a>
                  <a className="text-primary underline" href={tool.source}>
                    منبع رسمی <bdi>{tool.name}</bdi>
                  </a>
                  {tool.guideSlug ? (
                    <Link
                      className="text-primary underline"
                      prefetch={false}
                      href={`/blog/${tool.guideSlug}`}
                    >
                      راهنمای <bdi>{tool.name}</bdi>
                    </Link>
                  ) : null}
                </div>
                <p className="text-sm text-(--text-muted)">
                  تاریخ بررسی منبع{' '}
                  <time dateTime={tool.reviewedOn}>
                    <bdi>{tool.reviewedOn}</bdi>
                  </time>
                </p>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
