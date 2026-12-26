import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { init } = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({ init }));

beforeEach(() => {
  vi.resetModules();
  init.mockClear();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('SENTRY_DSN', 'http://synthetic@127.0.0.1:39999/1');
});
afterEach(() => vi.unstubAllEnvs());

it('keeps server monitoring configured without attaching the local-variable debugger', async () => {
  await import('../../sentry.server.config');

  expect(init).toHaveBeenCalledExactlyOnceWith({
    dsn: 'http://synthetic@127.0.0.1:39999/1',
    tracesSampleRate: 0.1,
    includeLocalVariables: false,
    beforeSend: expect.any(Function),
  });
});

it('does not enable stack-local inspection in development either', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  await import('../../sentry.server.config');

  expect(init).toHaveBeenCalledExactlyOnceWith({
    dsn: 'http://synthetic@127.0.0.1:39999/1',
    tracesSampleRate: 1,
    includeLocalVariables: false,
    beforeSend: expect.any(Function),
  });
});

it('removes synthetic authentication credentials from error events', async () => {
  await import('../../sentry.server.config');
  const beforeSend = init.mock.calls[0]?.[0].beforeSend;
  const event = beforeSend({
    request: {
      url: 'https://example.invalid/api/auth/reset-password?synthetic-canary#synthetic-canary',
      data: { token: 'synthetic-canary' },
      headers: { authorization: 'synthetic-canary' },
      cookies: { session: 'synthetic-canary' },
      query_string: 'synthetic-canary',
    },
  });
  expect(event.request).toEqual({ url: 'https://example.invalid/api/auth/reset-password' });
});
