import Image from 'next/image';
import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { aiFeatureEnabled } from '@/lib/ai/quota';
import { getAllPosts } from '@/lib/blog';
import { blogPostPath } from '@/lib/blog-path';
import { buildMetadata } from '@/lib/seo';
import { getPublicDiscoverCatalog } from '@/lib/server/publicDiscoverCatalog';
import DiscoverCatalogSections from './DiscoverCatalogSections';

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
  const guide = getAllPosts().find((post) => post.slug === 'iranian-ai-free-plans');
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
        {guide?.coverImage ? (
          <section aria-labelledby="featured-ai-guide" className="max-w-2xl space-y-3">
            <h2 id="featured-ai-guide" className="text-xl font-black text-(--text-primary)">
              راهنمای منتخب
            </h2>
            <Link
              href={blogPostPath(guide.slug)}
              aria-labelledby="featured-ai-guide-title"
              className="block overflow-hidden rounded-2xl border border-(--border-light) bg-(--surface-1) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              <Image
                src={guide.coverImage}
                alt=""
                width={1200}
                height={630}
                className="block h-auto w-full"
                unoptimized
              />
              <div className="space-y-2 p-4 sm:p-5">
                <h3
                  id="featured-ai-guide-title"
                  className="text-lg font-black leading-relaxed text-primary underline underline-offset-4"
                >
                  {guide.title}
                </h3>
                <p className="text-sm leading-7 text-(--text-secondary)">{guide.description}</p>
              </div>
            </Link>
          </section>
        ) : null}
        {cards?.length ? (
          <DiscoverCatalogSections cards={cards} />
        ) : (
          <p>{cards ? 'در حال حاضر کارتی منتشر نشده است.' : 'کاتالوگ موقتاً در دسترس نیست.'}</p>
        )}
        <nav aria-label="منابع مرتبط با هوش مصنوعی" className="flex flex-wrap gap-4">
          <Link className="text-primary underline" prefetch={false} href="/blog/api-key-security">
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
