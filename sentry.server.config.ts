import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env['SENTRY_DSN'],

  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,

  // Keep error monitoring and tracing, without starting the V8 debugger worker.
  includeLocalVariables: false,
});
