import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env['NEXT_PUBLIC_SENTRY_DSN'],

  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,

  // Auth links carry bearer challenges in fragments and the tools handle private documents.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  beforeSend(event) {
    if (typeof event.request?.url === 'string') {
      event.request.url = event.request.url.split('#')[0] ?? '';
    }
    return event;
  },
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb.category === 'navigation' && breadcrumb.data) {
      for (const key of ['to', 'from']) {
        const value = breadcrumb.data[key];
        if (typeof value === 'string') {
          breadcrumb.data[key] = value.split('#')[0];
        }
      }
    }
    return breadcrumb;
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
