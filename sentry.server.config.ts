import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env['SENTRY_DSN'],

  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,

  // Keep error monitoring and tracing, without starting the V8 debugger worker.
  includeLocalVariables: false,
  beforeSend(event) {
    const url = event.request?.url;
    if (typeof url === 'string' && /\/api\/auth(?:\/|$)/.test(url)) {
      // Authentication bodies and cookies include credentials and bearer challenges.
      delete event.request?.data;
      delete event.request?.cookies;
      delete event.request?.headers;
      delete event.request?.query_string;
      if (event.request) {
        event.request.url = url.split(/[?#]/)[0] ?? '';
      }
    }
    return event;
  },
});
