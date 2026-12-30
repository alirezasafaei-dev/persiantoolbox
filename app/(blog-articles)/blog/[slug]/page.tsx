import { blogPostPath } from '@/lib/blog-path';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { buildMetadata, siteUrl } from '@/lib/seo';
import {
  getPostBySlug,
  getPostMetadataBySlug,
  getAllPostSlugs,
  getRelatedPosts,
  getSeriesProgress,
  isBlogPostVisible,
  normalizeCategoryLabel,
  getCategoryRoute,
} from '@/lib/blog';
import BlogPost from '@/components/features/blog/BlogPost';
import BlogPostSchema from '@/components/seo/BlogPostSchema';
import FaqSchema from '@/components/seo/FaqSchema';
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema';
import { isFeatureEnabled } from '@/lib/features/availability';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
};

type MetadataImage = {
  url: string;
  width: number;
  height: number;
  alt: string;
};

function normalizeArticleContentHeadings(contentHtml: string): string {
  return contentHtml.replace(/<h1(\s[^>]*)?>/gi, '<h2$1>').replace(/<\/h1>/gi, '</h2>');
}

export async function generateStaticParams() {
  return getAllPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const post = getPostMetadataBySlug(slug);
    if (!isBlogPostVisible(post)) {
      return { title: 'مقاله یافت نشد', robots: { index: false, follow: false } };
    }

    let image: MetadataImage | undefined;
    if (post.coverImage) {
      image = {
        url: post.coverImage,
        width: 1200,
        height: 630,
        alt: post.coverAlt || post.title,
      };
    }

    const metadata = {
      title: `${post.title} - جعبه ابزار فارسی`,
      description: post.description,
      path: blogPostPath(post.slug),
      keywords: [
        'مقاله',
        post.title,
        post.category,
        'جعبه ابزار فارسی',
        'ابزار آنلاین رایگان',
        ...post.tags,
      ],
    };
    const baseMetadata = image ? buildMetadata({ ...metadata, image }) : buildMetadata(metadata);
    if (post.slug === 'llm-api-rate-limit-429') {
      const persianUrl = new URL(metadata.path, siteUrl).href;
      baseMetadata.alternates = {
        canonical: persianUrl,
        languages: {
          'fa-IR': persianUrl,
          en: 'https://llm.persiantoolbox.ir/guides/en/en-llm-api-rate-limit-429/',
          'x-default': persianUrl,
        },
      };
    }

    return {
      ...baseMetadata,
      openGraph: {
        ...(baseMetadata.openGraph ?? {}),
        type: 'article',
        publishedTime: post.date,
        modifiedTime: post.modifiedDate ?? post.date,
        authors: [post.author],
      },
    };
  } catch {
    return { title: 'مقاله یافت نشد', robots: { index: false, follow: false } };
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;

  let post;
  try {
    post = getPostBySlug(slug);
  } catch {
    notFound();
  }

  if (!post || !isBlogPostVisible(post)) {
    notFound();
  }

  const relatedPosts = getRelatedPosts(slug, 3);
  const seriesInfo = post.series ? getSeriesProgress(slug) : null;
  const categoryLabel = normalizeCategoryLabel(post.category);
  const normalizedPost = {
    ...post,
    contentHtml: normalizeArticleContentHeadings(post.contentHtml),
  };
  const breadcrumbItems = [
    { name: 'خانه', url: siteUrl },
    { name: 'بلاگ', url: `${siteUrl}/blog` },
    { name: categoryLabel, url: `${siteUrl}${getCategoryRoute(post.category)}` },
    { name: post.title, url: `${siteUrl}${blogPostPath(post.slug)}` },
  ];

  return (
    <SiteShell containerClassName="py-10">
      <BlogPostSchema
        title={post.title}
        description={post.description}
        date={post.date}
        modifiedDate={post.modifiedDate}
        author={post.author}
        slug={post.slug}
        coverImage={post.coverImage}
        tags={post.tags}
        wordCount={post.content.split(/\s+/).filter(Boolean).length}
        category={categoryLabel}
      />
      {post.faq.length > 0 ? <FaqSchema faq={post.faq} /> : null}
      <BreadcrumbSchema items={breadcrumbItems} />
      <nav
        aria-label="مسیر"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-(--text-muted)"
      >
        <Link href="/" className="hover:text-primary">
          خانه
        </Link>
        <span aria-hidden="true">/</span>
        <Link prefetch={false} href="/blog" className="hover:text-primary">
          بلاگ
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          prefetch={false}
          href={getCategoryRoute(post.category)}
          className="hover:text-primary"
        >
          {categoryLabel}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-(--text-secondary)" aria-current="page">
          {post.title}
        </span>
      </nav>
      <BlogPost
        post={normalizedPost}
        relatedPosts={relatedPosts}
        seriesInfo={seriesInfo}
        adsEnabled={isFeatureEnabled('ads')}
      />
    </SiteShell>
  );
}
