import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isGa4Enabled } from '@/lib/analytics/ga4Config';
import { getPlausibleOrigin, isPlausiblePilotEnabled } from '@/lib/analytics/plausibleConfig';

const generalCspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob: https://trustseal.enamad.ir",
  "font-src 'self' data:",
  "connect-src 'self' https://o4511624450670592.ingest.de.sentry.io",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
];

const enforcedOnlyCspDirectives = ['upgrade-insecure-requests'];

const securityHeaders: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Origin-Agent-Cluster': '?1',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
};

const PRIVATE_CACHE_CONTROL = 'private, no-store, no-cache, must-revalidate, max-age=0';
const PUBLIC_CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400';
const PRIVATE_PATHS = [
  '/admin/',
  '/account',
  '/dashboard',
  '/checkout',
  '/payments/',
  '/subscription',
  '/auth',
  '/favorites',
  '/history',
];

function getHstsHosts(): Set<string> {
  return new Set(
    (process.env['HSTS_HOSTS'] ?? 'persiantoolbox.ir')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

function shouldEnableHsts(): boolean {
  return process.env['NODE_ENV'] === 'production' && process.env['DISABLE_HSTS'] !== '1';
}

function normalizeHostname(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const firstHost = value.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!firstHost) {
    return null;
  }
  return firstHost.replace(/:\d+$/, '');
}

function resolveRequestHostname(request: NextRequest): string {
  const forwardedHost = normalizeHostname(request.headers.get('x-forwarded-host'));
  if (forwardedHost) {
    return forwardedHost;
  }
  const host = normalizeHostname(request.headers.get('host'));
  if (host) {
    return host;
  }
  return request.nextUrl.hostname.toLowerCase();
}

function isStaticOrSpecialAsset(pathname: string): boolean {
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/fonts/') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/.well-known/')
  ) {
    return true;
  }

  return /\.(?:avif|css|gif|ico|jpe?g|js|json|mjs|png|svg|txt|webmanifest|webp|woff2?)$/i.test(
    pathname,
  );
}

function getAnalyticsScriptOrigin(): string | null {
  if (isGa4Enabled()) {
    return 'https://www.googletagmanager.com';
  }
  return isPlausiblePilotEnabled() ? getPlausibleOrigin() : null;
}

function addAnalyticsDirective(directive: string): string {
  if (isGa4Enabled()) {
    if (directive.startsWith('img-src ')) {
      return `${directive} https://www.googletagmanager.com https://*.google-analytics.com`;
    }
    if (directive.startsWith('connect-src ')) {
      return `${directive} https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com`;
    }
    return directive;
  }
  const origin = getAnalyticsScriptOrigin();
  return origin && directive.startsWith('connect-src ') ? `${directive} ${origin}` : directive;
}

export function buildCsp(nonce: string) {
  const devScriptAllowance = process.env['NODE_ENV'] === 'production' ? '' : " 'unsafe-eval'";
  const nonceSource = nonce ? ` 'nonce-${nonce}'` : '';
  const plausibleOrigin = getAnalyticsScriptOrigin();
  const directives = [
    ...generalCspDirectives.slice(0, 7),
    `script-src 'self'${nonceSource}${devScriptAllowance}${plausibleOrigin ? ` ${plausibleOrigin}` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    ...generalCspDirectives.slice(7),
    ...enforcedOnlyCspDirectives,
  ];
  return directives.map(addAnalyticsDirective).join('; ');
}

export function buildReportOnlyCsp(nonce: string) {
  const devScriptAllowance = process.env['NODE_ENV'] === 'production' ? '' : " 'unsafe-eval'";
  const nonceSource = nonce ? ` 'nonce-${nonce}'` : '';
  const plausibleOrigin = getAnalyticsScriptOrigin();
  const directives = [
    ...generalCspDirectives.slice(0, 7),
    `script-src 'self'${nonceSource}${devScriptAllowance}${plausibleOrigin ? ` ${plausibleOrigin}` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    ...generalCspDirectives.slice(7),
  ];
  return directives.map(addAnalyticsDirective).join('; ');
}

export function buildStrictCsp(nonce: string) {
  const devScriptAllowance = process.env['NODE_ENV'] === 'production' ? '' : " 'unsafe-eval'";
  const nonceSource = nonce ? ` 'nonce-${nonce}'` : '';
  const plausibleOrigin = getAnalyticsScriptOrigin();
  const directives = [
    ...generalCspDirectives.slice(0, 7),
    `script-src 'self'${nonceSource}${devScriptAllowance}${plausibleOrigin ? ` ${plausibleOrigin}` : ''}`,
    `style-src 'self'${nonceSource}`,
    "style-src-attr 'unsafe-inline'",
    ...generalCspDirectives.slice(7),
  ];
  return directives.map(addAnalyticsDirective).join('; ');
}

export function proxy(request: NextRequest) {
  const nonce = crypto.randomUUID();
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  // A direct worker uses its response policy; page scripts retain the nonce policy.
  const pathname = request.nextUrl.pathname;
  const isWasmWorker =
    ['/ocr/v7/worker.min.js', '/pdf-engine/v1/document-worker.mjs'].includes(pathname) ||
    (process.env['NEXT_PUBLIC_WORD_PDF_PREVIEW'] === '1' && pathname === '/word-pdf/v1/worker.mjs');
  const workerCsp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
  const csp = isWasmWorker ? workerCsp : buildCsp(nonce);
  const reportOnlyCsp = isWasmWorker ? workerCsp : buildReportOnlyCsp(nonce);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('x-csp-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', reportOnlyCsp);
  requestHeaders.set('x-request-id', requestId);
  requestHeaders.set('x-correlation-id', requestId);

  const ingestSecret = process.env['ANALYTICS_INGEST_SECRET']?.trim();
  if (request.nextUrl.pathname === '/api/analytics' && ingestSecret) {
    requestHeaders.set('x-pt-analytics-secret', ingestSecret);
  }

  const hostname = resolveRequestHostname(request);

  const isProduction = process.env['NODE_ENV'] === 'production';
  if (isProduction && hostname.startsWith('www.')) {
    const url = request.nextUrl.clone();
    url.hostname = 'persiantoolbox.ir';
    return NextResponse.redirect(url, 308);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Content-Security-Policy-Report-Only', reportOnlyCsp);
  response.headers.set('x-request-id', requestId);
  response.headers.set('x-correlation-id', requestId);

  for (const [key, value] of Object.entries(securityHeaders)) {
    response.headers.set(key, value);
  }

  const isAdminPage = pathname.startsWith('/admin');
  const isAdminApi = pathname.startsWith('/api/admin') || pathname.startsWith('/api/push/send');
  const isProtectedRoute = isAdminPage || isAdminApi;

  if (isProtectedRoute) {
    const sessionToken = request.cookies.get('pt_session')?.value;
    if (!sessionToken) {
      if (isAdminApi) {
        return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
      }
      const url = request.nextUrl.clone();
      url.pathname = '/account';
      return NextResponse.redirect(url);
    }
  }

  const isApiOrAdmin = pathname.startsWith('/api/') || pathname.startsWith('/admin/');
  const isPrivatePage = PRIVATE_PATHS.some((p) => pathname.startsWith(p));
  // A shared HTML or RSC response could keep yesterday's answer past Tehran midnight.
  const isCalendar =
    pathname === '/date-tools/persian-calendar' || pathname === '/date-tools/persian-calendar/';
  if (isApiOrAdmin || isPrivatePage || isCalendar) {
    response.headers.set('Cache-Control', PRIVATE_CACHE_CONTROL);
    response.headers.set('CDN-Cache-Control', 'no-store');
    response.headers.set('Surrogate-Control', 'no-store');
  } else if (!isStaticOrSpecialAsset(pathname)) {
    response.headers.set('Cache-Control', PUBLIC_CACHE_CONTROL);
    response.headers.set('CDN-Cache-Control', 'public, s-maxage=3600');
    response.headers.set('Surrogate-Control', 'public, s-maxage=3600');
  }

  if (shouldEnableHsts() && getHstsHosts().has(hostname)) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload',
    );
  }

  return response;
}

export const middleware = proxy;

export const config = {
  matcher: '/:path*',
};
