import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as subscribe } from '@/app/api/newsletter/subscribe/route';
import { POST as unsubscribe } from '@/app/api/newsletter/unsubscribe/route';

const store = vi.hoisted(() => ({
  subscribe: vi.fn().mockResolvedValue({ ok: true }),
  unsubscribe: vi.fn().mockResolvedValue({ ok: true }),
}));
const limit = vi.hoisted(() => vi.fn().mockResolvedValue({ allowed: true }));
vi.mock('@/lib/server/newsletter-service', () => ({ getNewsletterService: () => store }));
vi.mock('@/lib/server/rateLimit', () => ({ rateLimit: limit, makeRateLimitKey: () => 'test' }));
vi.mock('@/lib/server/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

function request(body: string) {
  return new Request('http://localhost/api/newsletter', { method: 'POST', body });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe.each([
  { method: 'subscribe', post: subscribe, save: store.subscribe },
  { method: 'unsubscribe', post: unsubscribe, save: store.unsubscribe },
])('newsletter $method', ({ post, save }) => {
  it.each(['  test+pt@news.example.org  ', 'کاربر@نمونه.ایران'])(
    'accepts valid input %s',
    async (email) => {
      const res = await post(request(JSON.stringify({ email })));
      expect(res.status).toBe(200);
      expect(save).toHaveBeenCalledExactlyOnceWith(email.trim());
    },
  );

  it('rejects malformed JSON and non-string addresses before storage', async () => {
    for (const body of ['{', 'null', '{}', '{"email":123}', '{"email":[]}']) {
      expect((await post(request(body))).status).toBe(400);
    }
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects invalid separators, labels, overlong parts and oversized strings', async () => {
    for (const email of [
      'x@host',
      'x.y@.example',
      '.x@example.org',
      'x.@example.org',
      'x..y@example.org',
      'x@host..org',
      'x@a-.org',
      'a b@example.org',
      'a@b@example.org',
      'x@host.org\nextra',
      `${'x'.repeat(65)}@example.org`,
      `x@${'a'.repeat(64)}.org`,
      `x@${'ex.'.repeat(10000)}`,
    ]) {
      const res = await post(request(JSON.stringify({ email })));
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ ok: false });
    }
    expect(save).not.toHaveBeenCalled();
  });

  it('preserves rate limits before parsing or reading the store', async () => {
    limit.mockResolvedValueOnce({ allowed: false });
    expect((await post(request('{'))).status).toBe(429);
    expect(save).not.toHaveBeenCalled();
  });
});
