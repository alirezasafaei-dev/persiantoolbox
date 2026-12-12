/** @type {import('next').NextConfig} */

import withBundleAnalyzer from '@next/bundle-analyzer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isEnabled = (value) => ['1', 'true', 'yes', 'on'].includes(String(value ?? '').toLowerCase());
const v3RedirectsEnabled = isEnabled(process.env['FEATURE_V3_REDIRECTS']);

// Pull-request CI must never load Sentry build plugins or runtime transports.
const isGitHubPullRequest =
  process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_EVENT_NAME === 'pull_request';

if (
  isGitHubPullRequest &&
  ['SENTRY_AUTH_TOKEN', 'SENTRY_DSN', 'NEXT_PUBLIC_SENTRY_DSN'].some((key) => process.env[key])
) {
  throw new Error('Sentry credentials must be absent in pull-request CI');
}

const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  // Silence Turbopack error when using custom webpack config.
  turbopack: {
    resolveAlias: {
      '@shared/payments': './shared/packages/payments/src/index.ts',
      ...(isGitHubPullRequest ? { '@sentry/nextjs': './scripts/ci/sentry-noop.cjs' } : {}),
    },
  },
  outputFileTracingRoot: path.resolve(__dirname, '.'),
  outputFileTracingExcludes: {
    '/api/admin/ops/logs': ['./next.config.mjs'],
  },
  compress: true,
  poweredByHeader: false,

  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    formats: ['image/webp', 'image/avif'],
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  async redirects() {
    const baseRedirects = [
      // Preserve public URLs from the article date migrations.
      ...[
        ['/blog/2026-06-24-check-penalty-guide', '/blog/2026-06-18-check-penalty-guide'],
        [
          '/blog/2026-06-24-financial-dashboard-guide',
          '/blog/2026-06-19-financial-dashboard-guide',
        ],
        ['/blog/2026-06-24-hiring-cost-guide', '/blog/2026-06-20-hiring-cost-guide'],
        ['/blog/2026-06-24-invoice-generator-guide', '/blog/2026-06-21-invoice-generator-guide'],
        ['/blog/2026-06-24-legal-document-guide', '/blog/2026-06-22-legal-document-guide'],
        ['/blog/2026-06-24-mahr-calculator-guide', '/blog/2026-06-23-mahr-calculator-guide'],
        ['/blog/2026-06-24-premium-features-guide', '/blog/2026-06-29-premium-features-guide'],
        ['/blog/2026-06-24-profit-margin-guide', '/blog/2026-06-25-profit-margin-guide'],
        ['/blog/2026-06-24-report-generator-guide', '/blog/2026-06-26-report-generator-guide'],
        ['/blog/2026-06-24-salary-negotiation-tips', '/blog/2026-06-27-salary-negotiation-tips'],
        ['/blog/2026-06-24-vat-calculator-guide', '/blog/2026-06-28-vat-calculator-guide'],
        ['/blog/2026-06-26-address-converter-guide', '/blog/2026-06-27-address-converter-guide'],
        ['/blog/2026-06-26-bank-rate-comparator', '/blog/2026-06-28-bank-rate-comparator'],
        ['/blog/2026-06-26-blog-bookmarks-guide', '/blog/2026-06-29-blog-bookmarks-guide'],
        ['/blog/2026-06-26-resume-builder-guide', '/blog/2026-07-28-resume-builder-guide'],
      ].map(([source, destination]) => ({ source, destination, permanent: true })),
      // Keep this alias out of streamed HTML and point crawlers at the canonical page.
      { source: '/brand', destination: '/asdev', permanent: true },
      { source: '/plans', destination: '/pricing', permanent: false },
      {
        source: `/blog/tag/${encodeURIComponent(' استخدام')}`,
        destination: `/blog/tag/${encodeURIComponent('استخدام')}`,
        permanent: true,
      },
      // Redirect confirmed category aliases before React streaming starts.
      ...[
        ['نگارش', 'متن'],
        ['متنی', 'متن'],
        ['ابزارها', 'ابزار'],
        ['راهنماها', 'راهنما'],
        ['آموزش', 'آموزشی'],
      ].map(([alias, primary]) => ({
        source: `/blog/category/${encodeURIComponent(alias)}`,
        destination: `/blog/category/${encodeURIComponent(primary)}`,
        permanent: true,
      })),
      {
        source: '/image-compress',
        destination: '/image-tools',
        permanent: true,
      },
      {
        source: '/tools-dashboard',
        destination: '/tools',
        permanent: true,
      },
      {
        source: '/loan-calculator',
        destination: '/loan',
        permanent: true,
      },
      {
        source: '/salary-calculator',
        destination: '/salary',
        permanent: true,
      },
      {
        source: '/text-tools/resume-builder',
        destination: '/career-tools/resume-builder',
        permanent: true,
      },
      {
        source: '/asdev-portfolio',
        destination: '/asdev',
        permanent: true,
      },
      {
        source: '/brand/asdev-portfolio',
        destination: '/asdev',
        permanent: true,
      },
      {
        source: '/contract-tools/rental-contract',
        destination: '/contract-tools/lease-agreement',
        permanent: true,
      },
      {
        source: '/legal-documents',
        destination: '/contract-tools',
        permanent: true,
      },
      {
        source: '/pdf-tools/edit/add-header-footer',
        destination: '/pdf-tools/edit/add-page-numbers',
        permanent: true,
      },
      {
        source: '/pdf-tools/paginate',
        destination: '/pdf-tools/edit',
        permanent: true,
      },
      {
        source: '/pdf-tools/paginate/add-page-numbers',
        destination: '/pdf-tools/edit/add-page-numbers',
        permanent: true,
      },
      {
        source: '/topics/date-tools',
        destination: '/date-tools',
        permanent: true,
      },
      {
        source: '/topics/finance-tools',
        destination: '/tools',
        permanent: true,
      },
      {
        source: '/topics/pdf-tools',
        destination: '/pdf-tools',
        permanent: true,
      },
      {
        source: '/topics/image-tools',
        destination: '/image-tools',
        permanent: true,
      },
      {
        source: '/topics/text-tools',
        destination: '/text-tools',
        permanent: true,
      },
      {
        source: '/pdf-tools/compress',
        destination: '/pdf-tools/compress/compress-pdf',
        permanent: true,
      },
      {
        source: '/pdf-tools/edit',
        destination: '/pdf-tools/edit/add-page-numbers',
        permanent: true,
      },
      {
        source: '/pdf-tools/extract',
        destination: '/pdf-tools/extract/extract-text',
        permanent: true,
      },
      {
        source: '/pdf-tools/security',
        destination: '/pdf-tools/security/encrypt-pdf',
        permanent: true,
      },
      {
        source: '/pdf-tools/watermark',
        destination: '/pdf-tools/watermark/add-watermark',
        permanent: true,
      },
      {
        source: '/pdf-tools/convert',
        destination: '/pdf-tools/convert/pdf-to-text',
        permanent: true,
      },
      {
        source: '/pdf-tools/split',
        destination: '/pdf-tools/split/split-pdf',
        permanent: true,
      },
      {
        source: '/pdf-tools/edit/reorder-pdf',
        destination: '/pdf-tools/edit/reorder-pages',
        permanent: true,
      },
      {
        source: '/pdf-tools/edit/delete-pdf-pages',
        destination: '/pdf-tools/edit/delete-pages',
        permanent: true,
      },
      {
        source: '/pdf-tools/converter/pdf-to-word',
        destination: '/pdf-tools/convert/pdf-to-text',
        permanent: true,
      },
      {
        source: '/check-penalty',
        destination: '/tools/check-penalty',
        permanent: true,
      },
      {
        source: '/loan-vs-investment',
        destination: '/tools/loan-vs-investment',
        permanent: true,
      },
      {
        source: '/overtime-calculator',
        destination: '/tools/overtime-calculator',
        permanent: true,
      },
      {
        source: '/leave-calculator',
        destination: '/tools/leave-calculator',
        permanent: true,
      },
      {
        source: '/inflation-calculator',
        destination: '/tools/inflation-calculator',
        permanent: true,
      },
      {
        source: '/blog/2026-06-26-ocr-persian-guide',
        destination: '/blog/2026-06-19-ocr-persian-guide',
        permanent: true,
      },
    ];

    if (!v3RedirectsEnabled) {
      return baseRedirects;
    }

    return [
      ...baseRedirects,
      {
        source: '/roadmap-board',
        destination: '/deployment-roadmap',
        permanent: true,
      },
      {
        source: '/subscription-roadmap',
        destination: '/plans',
        permanent: true,
      },
      {
        source: '/developers',
        destination: '/topics',
        permanent: true,
      },
    ];
  },

  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/34914740.txt',
          destination: '/api/enamad-verification',
        },
        {
          source: '/.well-known/security.txt',
          destination: '/api/security-txt',
        },
      ],
    };
  },

  // برای پشتیبانی از فایل‌های بزرگ و پردازش آفلاین
  webpack: (config, { isServer }) => {
    config.resolve = config.resolve || {};
    if (isGitHubPullRequest) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@sentry/nextjs$': path.resolve(__dirname, 'scripts/ci/sentry-noop.cjs'),
      };
    }
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      fs: false,
      path: false,
      os: false,
    };
    config.module.rules.push({
      test: /pdf\.worker(\.min)?\.mjs$/,
      type: 'asset/resource',
    });

    // Externalize server-only dependencies to reduce client bundle
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push({
        pg: 'commonjs pg',
        'node:sqlite': 'commonjs node:sqlite',
      });
    }

    if (config.optimization?.minimizer) {
      config.optimization.minimizer = config.optimization.minimizer.map((minimizer) => {
        if (minimizer?.constructor?.name === 'TerserPlugin') {
          minimizer.options = {
            ...minimizer.options,
            exclude: /pdf\.worker(\.min)?\.mjs$/,
            terserOptions: {
              ...minimizer.options.terserOptions,
              compress: {
                ...minimizer.options.terserOptions?.compress,
                drop_debugger: true,
              },
            },
          };
        }
        return minimizer;
      });
    }
    return config;
  },

  async headers() {
    const isProduction = process.env.NODE_ENV === 'production';
    const baseHeaders = [
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ];

    if (isProduction) {
      baseHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      });
    }

    return [
      {
        source: '/(.*)',
        headers: baseHeaders,
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, max-age=0' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, max-age=0' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/opengraph-image',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/:path*/opengraph-image',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/images/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        source: '/icons/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/.well-known/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        source: '/icon.svg',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/apple-touch-icon.svg',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/favicon.ico',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
    ];
  },
};

const withAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const analyzedConfig = withAnalyzer(nextConfig);

async function configureSentry() {
  const { withSentryConfig } = await import('@sentry/nextjs');
  return withSentryConfig(analyzedConfig, {
    org: 'persiantoolbox',
    project: 'persiantoolbox',

    authToken: process.env.SENTRY_AUTH_TOKEN,

    widenClientFileUpload: true,
    tunnelRoute: '/monitoring',
    silent: !process.env.CI,
  });
}

export default isGitHubPullRequest ? analyzedConfig : await configureSentry();
