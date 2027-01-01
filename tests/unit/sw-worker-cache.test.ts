import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type Asset = { url: string; method: string; destination: string };
type Entry = { url: string; ok: boolean; clone: () => Entry };
type FetchEvent = { request: Asset; respondWith: (response: Promise<Entry>) => void };

function boot() {
  const origin = 'https://example.test';
  const handlers = new Map<string, (event: FetchEvent) => void>();
  // Cache Storage ignores fragments in lookup, but a cached worker response
  // can still supply the original worker's fragment to location.href.
  const key = (request: Asset | string) => {
    const url = new URL(typeof request === 'string' ? request : request.url, origin);
    url.hash = '';
    return url.href;
  };
  const entries = new Map<string, Entry>();
  const cache = {
    match: async (request: Asset | string) => entries.get(key(request)),
    put: async (request: Asset | string, response: Entry) => {
      entries.set(key(request), response);
    },
  };
  const fetch = vi.fn(async (request: Asset) => {
    const response: Entry = { url: request.url, ok: true, clone: () => response };
    return response;
  });
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    URL,
    fetch,
    caches: { open: async () => cache },
    self: {
      location: { origin },
      addEventListener: (type: string, handler: (e: FetchEvent) => void) =>
        handlers.set(type, handler),
    },
  });
  async function request(path: string, destination = 'worker') {
    const handler = handlers.get('fetch');
    if (!handler) {
      throw new Error('Missing application fetch handler');
    }
    const asset = { method: 'GET', url: new URL(path, origin).href, destination };
    let reply: Promise<Entry> | undefined;
    handler({
      request: asset,
      respondWith: (r) => {
        reply = r;
      },
    });
    return reply ?? fetch(asset);
  }
  return { request, fetch };
}

describe('application worker cache identity', () => {
  it.each([
    ['pdf', 'image'],
    ['image', 'pdf'],
  ])('keeps %s and %s bootstraps distinct', async (first, second) => {
    const { request, fetch } = boot();
    const url = '/_next/static/chunks/turbopack-worker-example.js';
    for (const name of [first, second, first]) {
      const path = `${url}#params=${encodeURIComponent(JSON.stringify([[`${name}.js`]]))}`;
      expect(new URL((await request(path)).url).hash).toBe(
        new URL(path, 'https://example.test').hash,
      );
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [asset] of fetch.mock.calls) {
      expect(new URL(asset.url).search).toBe('');
      expect(asset.url).toContain('#params=');
    }
  });
  it('keeps ordinary static scripts cache-first', async () => {
    const { request, fetch } = boot();
    const path = '/_next/static/chunks/shared.js';
    await request(path, 'script');
    await request(path, 'script');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
