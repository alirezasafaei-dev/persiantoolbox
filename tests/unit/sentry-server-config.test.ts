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
  });
});

it('does not enable stack-local inspection in development either', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  await import('../../sentry.server.config');

  expect(init).toHaveBeenCalledExactlyOnceWith({
    dsn: 'http://synthetic@127.0.0.1:39999/1',
    tracesSampleRate: 1,
    includeLocalVariables: false,
  });
});
