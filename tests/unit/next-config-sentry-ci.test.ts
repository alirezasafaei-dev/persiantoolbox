import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const stubs = vi.hoisted(() => ({ wrap: vi.fn(), loadSdk: vi.fn() }));
vi.mock('@sentry/nextjs', () => {
  stubs.loadSdk();
  return { withSentryConfig: stubs.wrap };
});

beforeEach(() => {
  vi.resetModules();
  stubs.loadSdk.mockClear();
  stubs.wrap.mockReset().mockImplementation((config) => config);
  vi.stubEnv('GITHUB_ACTIONS', 'true');
  vi.stubEnv('GITHUB_EVENT_NAME', 'pull_request');
  for (const key of ['SENTRY_AUTH_TOKEN', 'SENTRY_DSN', 'NEXT_PUBLIC_SENTRY_DSN']) {
    vi.stubEnv(key, '');
  }
});
afterEach(() => vi.unstubAllEnvs());

it('skips SDK import and uses the no-op for both bundlers on PRs', async () => {
  const { default: config } = await import('../../next.config.mjs');
  expect(stubs.loadSdk).not.toHaveBeenCalled();
  expect(stubs.wrap).not.toHaveBeenCalled();
  expect(config.turbopack?.resolveAlias?.['@sentry/nextjs']).toBe('./scripts/ci/sentry-noop.cjs');
  const configureWebpack = config.webpack;
  if (!configureWebpack) throw new Error('Webpack config is required');
  const webpack = configureWebpack({ module: { rules: [] } }, { isServer: true } as Parameters<
    typeof configureWebpack
  >[1]);
  expect(webpack.resolve.alias['@sentry/nextjs$']).toMatch(/sentry-noop\.cjs$/);
});

it.each(['SENTRY_AUTH_TOKEN', 'SENTRY_DSN', 'NEXT_PUBLIC_SENTRY_DSN'])(
  'rejects %s in PR CI without importing the SDK or displaying the value',
  async (key) => {
    vi.stubEnv(key, 'synthetic-value');
    await expect(import('../../next.config.mjs')).rejects.toThrow(
      'Sentry credentials must be absent in pull-request CI',
    );
    expect(stubs.loadSdk).not.toHaveBeenCalled();
    expect(stubs.wrap).not.toHaveBeenCalled();
  },
);

it('invokes the existing wrapper on a non-PR event', async () => {
  vi.stubEnv('GITHUB_EVENT_NAME', 'push');
  const { default: config } = await import('../../next.config.mjs');
  expect(stubs.loadSdk).toHaveBeenCalledOnce();
  expect(stubs.wrap).toHaveBeenCalledOnce();
  expect(config.turbopack?.resolveAlias).not.toHaveProperty('@sentry/nextjs');
});
