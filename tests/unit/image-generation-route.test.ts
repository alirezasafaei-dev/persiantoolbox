import { randomBytes, randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSession, ImageError } from '@/services/image-generation/core.mjs';
import type * as ImageCore from '@/services/image-generation/core.mjs';

const store = vi.hoisted(() => ({
  submit: vi.fn(),
  latest: vi.fn(),
  checkAdmission: vi.fn(),
  get: vi.fn(),
  image: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock('@/services/image-generation/core.mjs', async (importOriginal) => ({
  ...(await importOriginal<typeof ImageCore>()),
  createStore: () => store,
}));
vi.mock('pg', () => ({
  Pool: class {
    on() {}
  },
}));
import { GET, POST } from '@/app/api/image-generation/route';

const origin = 'https://image-test.example';
const key = randomBytes(32);
function request(
  method: string,
  data?: unknown,
  overrides: Record<string, string> = {},
  query = '',
) {
  return new NextRequest(`${origin}/api/image-generation${query}`, {
    method,
    headers: {
      origin,
      'content-type': 'application/json',
      cookie: `pt_image_session=${newSession(key)}`,
      ...overrides,
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('IMAGE_GENERATION_ENABLED', 'true');
  vi.stubEnv('IMAGE_GENERATION_PUBLIC_ORIGIN', origin);
  vi.stubEnv('IMAGE_GENERATION_KEY', key.toString('base64'));
  vi.stubEnv('IMAGE_GENERATION_DATABASE_URL', 'postgres://image-test.example/test');
});
afterEach(() => vi.unstubAllEnvs());
describe('image generation HTTP trust boundaries', () => {
  it('rejects plaintext production configuration before job access or cookie creation', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('IMAGE_GENERATION_PUBLIC_ORIGIN', 'http://image-test.example');
    const res = await GET(request('GET', undefined, { cookie: '' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: 'not_configured' });
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(store.latest).not.toHaveBeenCalled();
  });
  it('fails closed while disabled', async () => {
    vi.stubEnv('IMAGE_GENERATION_ENABLED', 'false');
    const res = await POST(request('POST', { action: 'create' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: 'disabled' });
    expect(store.submit).not.toHaveBeenCalled();
  });
  it('rejects foreign origins and cross-site reads before accessing jobs', async () => {
    expect((await POST(request('POST', {}, { origin: 'https://foreign.example' }))).status).toBe(
      403,
    );
    expect((await GET(request('GET', undefined, { 'sec-fetch-site': 'cross-site' }))).status).toBe(
      403,
    );
    expect(store.submit).not.toHaveBeenCalled();
    expect(store.latest).not.toHaveBeenCalled();
  });
  it('requires explicit consent before external processing', async () => {
    const res = await POST(
      request('POST', { action: 'create', consent: false, prompt: 'test image' }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: 'consent_required' });
    expect(store.submit).not.toHaveBeenCalled();
  });
  it('does not disclose jobs to a forged guest session', async () => {
    const res = await GET(
      request('GET', undefined, { cookie: 'pt_image_session=forged' }, `?id=${randomUUID()}`),
    );
    expect(res.status).toBe(404);
    expect(store.get).not.toHaveBeenCalled();
  });
  it('bounds request bodies without creating a job', async () => {
    const res = await POST(
      request('POST', { action: 'create', consent: true, prompt: 'a'.repeat(9000) }),
    );
    expect(res.status).toBe(400);
    expect(store.submit).not.toHaveBeenCalled();
  });
  it('returns an owned image with its actual format and private cache policy', async () => {
    store.image.mockResolvedValue({ bytes: Buffer.alloc(64), mime: 'image/png' });
    const res = await GET(request('GET', undefined, {}, `?id=${randomUUID()}&image=1`));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-disposition')).toContain('.png');
    expect(store.image).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
      expect.any(String),
    );
  });
  it('checks a fresh guest before allowing submission without consuming a job or quota', async () => {
    store.checkAdmission.mockResolvedValueOnce(undefined);
    const response = await GET(request('GET', undefined, { cookie: '', 'x-real-ip': '127.0.0.1' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(await response.json()).toEqual({ job: null, available: true });
    expect(store.checkAdmission).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
      '127.0.0.1',
    );
    expect(store.latest).not.toHaveBeenCalled();
    expect(store.submit).not.toHaveBeenCalled();
  });

  it.each([
    ['unavailable', 503],
    ['quota_reached', 429],
    ['queue_full', 429],
  ] as const)('closes new sessions on %s and preserves retry semantics', async (code, status) => {
    store.checkAdmission.mockRejectedValueOnce(new ImageError(code));
    const response = await GET(request('GET', undefined, { cookie: '' }));
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toBeNull();
    if (status === 429) expect(response.headers.get('retry-after')).toBe('60');
    expect(await response.json()).toEqual({ code });
    expect(store.submit).not.toHaveBeenCalled();
  });

  it('treats a failed readiness query as unavailable without leaking the failure', async () => {
    store.checkAdmission.mockRejectedValueOnce(new Error('synthetic backend detail'));
    const response = await GET(request('GET', undefined, { cookie: '' }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: 'unavailable' });
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('still returns the owned latest job when new admissions are closed', async () => {
    const job = { id: randomUUID(), status: 'ready' };
    store.latest.mockResolvedValueOnce(job);
    store.checkAdmission.mockRejectedValueOnce(new ImageError('unavailable'));
    const response = await GET(request('GET'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ job, available: false, code: 'unavailable' });
    expect(store.latest.mock.calls[0]?.[0]).toBe(store.checkAdmission.mock.calls[0]?.[0]);
    expect(store.submit).not.toHaveBeenCalled();
  });

  it('keeps owned status, cancellation and downloads independent from acceptance of new work', async () => {
    const id = randomUUID();
    store.get.mockResolvedValueOnce({ id, status: 'running' });
    store.cancel.mockResolvedValueOnce({ id, status: 'cancelled' });
    const status = await GET(request('GET', undefined, {}, `?id=${id}`));
    const cancel = await POST(request('POST', { action: 'cancel', id }));
    expect(status.status).toBe(200);
    expect(cancel.status).toBe(200);
    expect(store.checkAdmission).not.toHaveBeenCalled();
    expect(store.submit).not.toHaveBeenCalled();
  });

  it('refuses an unavailable returning guest without a pending or retained job', async () => {
    store.latest.mockResolvedValueOnce(null);
    store.checkAdmission.mockRejectedValueOnce(new ImageError('unavailable'));
    const res = await GET(request('GET'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: 'unavailable' });
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(store.submit).not.toHaveBeenCalled();
  });

  it('does not disclose a readiness query exception in the response for an owned job', async () => {
    const job = { id: randomUUID(), status: 'running' };
    store.latest.mockResolvedValueOnce(job);
    store.checkAdmission.mockRejectedValueOnce(new Error('synthetic admission detail'));
    const res = await GET(request('GET'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ job, available: false, code: 'unavailable' });
    expect(store.submit).not.toHaveBeenCalled();
  });
});
