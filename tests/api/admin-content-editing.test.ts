import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, PATCH, POST, PUT } from '@/app/api/admin/content/route';
import { parseBlogDocument, writeBlogDocument } from '@/lib/blog-document';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  notify: vi.fn(),
  query: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  mkdir: vi.fn(),
}));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: mocks.authorize }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/push', () => ({ broadcastPushNotification: mocks.notify }));
vi.mock('@/lib/server/db', () => ({ query: mocks.query }));
vi.mock('@/lib/server/request-observability', () => ({ logApiEvent: vi.fn() }));
vi.mock('node:fs/promises', () => ({
  default: {
    readFile: mocks.read,
    writeFile: mocks.write,
    mkdir: mocks.mkdir,
    access: vi.fn(),
    readdir: vi.fn().mockResolvedValue(['article.md']),
  },
}));

const endpoint = 'http://localhost/api/admin/content';
const original = {
  data: {
    title: 'مقالهٔ نمونه',
    slug: 'original-alias',
    date: '2026-02-01',
    tags: ['الف، ب', 'یادداشت'],
    author: 'تیم آزمایشی',
    published: true,
    seriesOrder: 1,
    faq: [{ question: 'پرسش', answer: 'پاسخ' }],
    relatedPosts: ['previous'],
  },
  content: '\n**متن مقاله**\n\npublished: false\n---\nپایان',
};
function request(method: string, payload: unknown) {
  return new Request(endpoint, { method, body: JSON.stringify(payload) });
}
function written() {
  const text = mocks.write.mock.calls[0]?.[1];
  expect(typeof text).toBe('string');
  return parseBlogDocument(text);
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', undefined);
  mocks.authorize.mockResolvedValue({ ok: true, user: { id: 'fixture' } });
  mocks.read.mockResolvedValue(writeBlogDocument(original));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('authenticated article editing', () => {
  it('only reads the body for an authorized detail request with one valid slug', async () => {
    mocks.authorize.mockResolvedValueOnce({ ok: false, status: 401 });
    const detail = () => GET(new Request(`${endpoint}?slug=article`));
    expect((await detail()).status).toBe(401);
    expect((await GET(new Request(`${endpoint}?slug=bad%2Fname`))).status).toBe(400);
    expect(mocks.read).not.toHaveBeenCalled();
    const response = await detail();
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect((await response.json()).post).toMatchObject({
      slug: 'article',
      content: original.content,
      tags: original.data.tags,
    });
    const list = await (await GET(new Request(endpoint))).json();
    expect(list.posts[0]).not.toHaveProperty('content');
    expect(list.posts[0].title).toBe(original.data.title);
  });

  it('quotes metadata and treats Markdown delimiters as text on creation', async () => {
    const body = {
      slug: 'article',
      title: 'یک "عنوان" و \\ مسیر\npublished: true',
      description: 'شرح\n---\nدنباله',
      tags: ['یک, دو', 'نقل "قول"'],
      author: 'آزمون: یک',
      content: '---\nعنوان سند\n---\nمتن',
    };
    const response = await POST(request('POST', body));
    expect(response.status).toBe(200);
    expect(written()).toMatchObject({
      data: {
        title: body.title,
        author: body.author,
        description: body.description,
        tags: body.tags,
        published: false,
      },
      content: body.content,
    });
    expect(mocks.write.mock.calls[0]?.[2]).toMatchObject({ flag: 'wx' });
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('does not overwrite an existing slug through the create endpoint', async () => {
    mocks.write.mockRejectedValueOnce(Object.assign(new Error('exists'), { code: 'EEXIST' }));
    const response = await POST(
      request('POST', { title: 'عنوان', slug: 'article', published: true }),
    );
    expect(response.status).toBe(409);
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it('preserves the body, aliases and nested metadata during a partial update', async () => {
    const response = await PUT(
      request('PUT', { slug: 'article', title: 'بعد از ویرایش', date: '2030-01-01', faq: [] }),
    );
    expect(response.status).toBe(200);
    expect(written()).toEqual({
      data: { ...original.data, title: 'بعد از ویرایش' },
      content: original.content,
    });
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it('does not lose an article on empty input, malformed metadata or invalid field types', async () => {
    for (const patch of [
      { content: '  ' },
      { published: 'false' },
      { title: 2 },
      { tags: [1] },
      { slug: ['article'] },
    ]) {
      expect((await PUT(request('PUT', { slug: 'article', ...patch }))).status).toBe(400);
    }
    mocks.read.mockResolvedValueOnce('---\ntitle: unfinished\ntext');
    expect((await PUT(request('PUT', { slug: 'article', title: 'بعد' }))).status).toBe(422);
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('changes publication metadata only and avoids duplicate notifications', async () => {
    const hide = await PATCH(request('PATCH', { action: 'unpublish', slugs: ['article'] }));
    expect((await hide.json()).processed).toBe(1);
    const hidden = written();
    expect(hidden.content).toBe(original.content);
    expect(hidden.data).toEqual({ ...original.data, published: false });
    mocks.read.mockResolvedValueOnce(writeBlogDocument(hidden));
    const publish = () => PATCH(request('PATCH', { action: 'publish', slugs: ['article'] }));
    await publish();
    await publish();
    expect(mocks.notify).toHaveBeenCalledTimes(1);
  });

  it('supports CRLF, rejects non-YAML engine hints and keeps trailing newlines', () => {
    const parsed = parseBlogDocument("---\r\ntitle: 'الف'\r\n---\r\nمتن\r\n");
    expect(parsed.content).toBe('متن\r\n');
    expect(parseBlogDocument(writeBlogDocument(parsed))).toEqual(parsed);
    expect(() => parseBlogDocument('---other\ntitle: x\n---\ntext')).toThrow();
    expect(() => parseBlogDocument('---\ntitle: x\n---extra\ntext')).toThrow();
  });
});
