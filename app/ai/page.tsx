import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { aiFeatureEnabled } from '@/lib/ai/quota';
import { buildMetadata } from '@/lib/seo';
import { getPublicDiscoverCatalog } from '@/lib/server/publicDiscoverCatalog';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const cards = await getPublicDiscoverCatalog();
  return buildMetadata({
    title: 'کاتالوگ ابزارهای هوش مصنوعی | جعبه ابزار فارسی',
    description:
      'پلن‌های رایگان و محدودیت‌های ابزارهای هوش مصنوعی را مقایسه کنید و به ابزار و مستندات رسمی برسید.',
    path: '/ai',
    robots: cards?.length ? undefined : { index: false, follow: true },
  });
}

export default async function AiHubPage() {
  const cards = await getPublicDiscoverCatalog();
  return (
    <SiteShell containerClassName="py-10 sm:py-16">
      <div dir="rtl" className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-black leading-relaxed text-(--text-primary) sm:text-5xl">
            کاتالوگ ابزارهای هوش مصنوعی
          </h1>
          <p className="text-sm leading-8 text-(--text-secondary)">
            کاربرد هر ابزار، محدودیت پلن رایگان و منبع رسمی آن را ببینید.
          </p>
        </header>
        {!cards?.length && (
          <p>{cards ? 'در حال حاضر کارتی منتشر نشده است.' : 'کاتالوگ موقتاً در دسترس نیست.'}</p>
        )}
        <div className="grid gap-5 md:grid-cols-3">
          {cards?.map((tool) => (
            <article
              key={tool.id}
              id={tool.id}
              className="space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-1) p-5"
            >
              <p className="text-sm font-bold text-primary">{tool.category}</p>
              <h2 className="text-xl font-black text-(--text-primary)">
                <bdi>{tool.name}</bdi>
              </h2>
              <p className="text-sm leading-7 text-(--text-secondary)">{tool.description}</p>
              <p className="text-sm leading-7 text-(--text-secondary)">{tool.plan}</p>
              <div className="flex flex-wrap gap-4 text-sm">
                <a className="text-primary underline" href={tool.url}>
                  ورود به <bdi>{tool.name}</bdi>
                </a>
                <a className="text-primary underline" href={tool.source}>
                  منبع رسمی <bdi>{tool.name}</bdi>
                </a>
                {tool.guideSlug ? (
                  <Link className="text-primary underline" href={`/blog/${tool.guideSlug}`}>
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
        <nav aria-label="منابع مرتبط با هوش مصنوعی" className="flex flex-wrap gap-4">
          <Link className="text-primary underline" href="/blog/api-key-security">
            راهنمای حفاظت از کلید API
          </Link>
          <Link className="text-primary underline" href="/developers/api">
            کاتالوگ API جعبه ابزار فارسی
          </Link>
          {aiFeatureEnabled() && (
            <Link className="text-primary underline" href="/ai/chat">
              گفت‌وگوی هوشمند جعبه ابزار فارسی
            </Link>
          )}
        </nav>
      </div>
    </SiteShell>
  );
}
