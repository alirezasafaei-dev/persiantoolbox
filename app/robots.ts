import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        // Permit the public fonts identified by the smartphone rendering test.
        allow: [
          '/',
          '/fonts/Vazirmatn-Regular.woff2$',
          '/fonts/Vazirmatn-Bold.woff2$',
          '/fonts/Vazirmatn-SemiBold.woff2$',
          '/fonts/NotoSans-Regular.woff2$',
        ],
        disallow: [
          '/admin/',
          '/auth/',
          '/api/',
          '/checkout/',
          '/search?',
          '/fonts/',
          '/opengraph-image',
        ],
      },
      {
        userAgent: ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'],
        allow: '/',
        disallow: ['/admin/', '/auth/', '/checkout/', '/api/', '/fonts/', '/opengraph-image'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
