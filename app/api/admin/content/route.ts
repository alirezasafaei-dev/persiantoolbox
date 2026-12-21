import fs from 'node:fs/promises';
import pathMod from 'node:path';
import { NextResponse } from 'next/server';
import { isBlogSlug } from '@/lib/blog-path';
import {
  blogMetadata,
  parseBlogDocument,
  readBlogEdit,
  writeBlogDocument,
} from '@/lib/blog-document';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import { logApiEvent } from '@/lib/server/request-observability';
import { isSameOrigin } from '@/lib/server/csrf';
import { makeRateLimitKey, rateLimit } from '@/lib/server/rateLimit';
import { rateLimitPolicies } from '@/lib/server/rateLimitPolicies';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CONTENT_DIR = 'content/blog';

function safeSlug(slug: unknown): string | null {
  return isBlogSlug(slug) ? slug : null;
}

function getContentDir() {
  return pathMod.join(process.cwd(), CONTENT_DIR);
}

async function enforceContentRateLimit(
  request: Request,
  userId: string,
): Promise<NextResponse | null> {
  if (!process.env['DATABASE_URL']?.trim()) {
    return null;
  }
  const { limit, windowMs, keyPrefix } = rateLimitPolicies.adminSiteSettings;
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(windowMs) || windowMs <= 0) {
    return null;
  }
  try {
    const key = makeRateLimitKey(keyPrefix, request, userId);
    const result = await rateLimit(key, { limit, windowMs });
    if (!result.allowed) {
      return NextResponse.json(
        { ok: false, reason: 'RATE_LIMITED', resetAt: result.resetAt },
        { status: 429 },
      );
    }
    return null;
  } catch {
    return null;
  }
}

function denyIfNotAdmin(request: Request): NextResponse | null {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, errors: ['درخواست از مبدأ نامعتبر است.'] },
      { status: 403 },
    );
  }
  return null;
}

type PostMeta = ReturnType<typeof blogMetadata>;

async function readPostMeta(contentDir: string, file: string): Promise<PostMeta | null> {
  const slug = file.slice(0, -3);
  if (!isBlogSlug(slug)) {
    return null;
  }
  try {
    const source = await fs.readFile(pathMod.join(contentDir, file), 'utf8');
    return blogMetadata(slug, parseBlogDocument(source).data);
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const admin = await requireAdminFromRequest(request);
    if (!admin.ok) {
      return NextResponse.json({ ok: false }, { status: admin.status });
    }

    logApiEvent(request, { route: 'admin.content.get', event: 'request' });

    const contentDir = getContentDir();
    const slug = new URL(request.url).searchParams.get('slug');
    if (slug !== null) {
      if (!isBlogSlug(slug)) {
        return NextResponse.json({ ok: false }, { status: 400 });
      }
      try {
        const source = await fs.readFile(pathMod.join(contentDir, `${slug}.md`), 'utf8');
        const { data, content } = parseBlogDocument(source);
        return NextResponse.json(
          { ok: true, post: { ...blogMetadata(slug, data), content } },
          { headers: { 'Cache-Control': 'private, no-store' } },
        );
      } catch (error) {
        const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
        return NextResponse.json({ ok: false }, { status: missing ? 404 : 422 });
      }
    }

    let posts: PostMeta[] = [];
    try {
      await fs.access(contentDir);
      const files = await fs.readdir(contentDir);
      const mdFiles = files.filter((f: string) => f.endsWith('.md') && !f.startsWith('_'));
      const metas = await Promise.all(mdFiles.map((f: string) => readPostMeta(contentDir, f)));
      posts = metas.filter((m): m is PostMeta => m !== null);
    } catch {
      return NextResponse.json({ ok: false }, { status: 500 });
    }

    const categories = [...new Set(posts.map((p) => p.category))];
    const tags = [...new Set(posts.flatMap((p) => p.tags))];

    return NextResponse.json({ ok: true, posts, categories, tags });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const corsError = denyIfNotAdmin(request);
  if (corsError) {
    return corsError;
  }

  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status });
  }

  const limited = await enforceContentRateLimit(request, admin.user.id);
  if (limited) {
    return limited;
  }

  logApiEvent(request, { route: 'admin.content.post', event: 'request' });

  try {
    const edit = readBlogEdit(await request.json().catch(() => null));
    if (!edit?.title || !edit.slug) {
      return NextResponse.json(
        { ok: false, error: 'عنوان، نامک و مقادیر معتبر الزامی هستند.' },
        { status: 400 },
      );
    }
    const { slug, title, content = '', published = false, ...fields } = edit;
    const validSlug = safeSlug(slug);
    if (!validSlug) {
      return NextResponse.json(
        { ok: false, error: 'نامک فقط شامل حروف، اعداد، خط تیره و زیرخط باشد.' },
        { status: 400 },
      );
    }

    const contentDir = getContentDir();
    await fs.mkdir(contentDir, { recursive: true });

    const filePath = pathMod.join(contentDir, `${validSlug}.md`);
    const resolvedDir = pathMod.resolve(contentDir);
    if (!pathMod.resolve(filePath).startsWith(resolvedDir)) {
      return NextResponse.json({ ok: false, error: 'مسیر نامعتبر است.' }, { status: 400 });
    }

    const document = writeBlogDocument({
      data: {
        slug: validSlug,
        title,
        date: new Date().toISOString().slice(0, 10),
        author: '',
        category: 'عمومی',
        tags: [],
        description: '',
        coverImage: '',
        ...fields,
        published,
      },
      content,
    });

    try {
      await fs.writeFile(filePath, document, { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        return NextResponse.json(
          { ok: false, error: 'این نامک قبلاً استفاده شده است.' },
          { status: 409 },
        );
      }
      throw error;
    }

    try {
      const { query } = await import('@/lib/server/db');
      await query(
        'INSERT INTO admin_audit_log (action, user_id, user_name, details) VALUES ($1, $2, $3, $4)',
        ['content_update', admin.user.id, admin.user.email, `محتوای جدید ایجاد شد: ${validSlug}`],
      );
    } catch {
      // audit log is best-effort
    }

    if (published) {
      try {
        const { broadcastPushNotification } = await import('@/lib/server/push');
        await broadcastPushNotification(
          JSON.stringify({
            title: 'مطلب جدید در جعبه ابزار فارسی',
            body: title,
            url: `/blog/${validSlug}`,
            icon: '/icons/icon-192.png',
            badge: '/icons/badge-72.png',
            timestamp: Date.now(),
          }),
        );
      } catch {
        // push is best-effort
      }
    }

    return NextResponse.json({ ok: true, slug: validSlug });
  } catch {
    return NextResponse.json({ ok: false, error: 'خطا در ایجاد پست.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const corsError = denyIfNotAdmin(request);
  if (corsError) {
    return corsError;
  }

  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status });
  }

  const limited = await enforceContentRateLimit(request, admin.user.id);
  if (limited) {
    return limited;
  }

  logApiEvent(request, { route: 'admin.content.put', event: 'request' });

  try {
    const edit = readBlogEdit(await request.json().catch(() => null));
    if (!edit) {
      return NextResponse.json({ ok: false, error: 'اطلاعات مقاله نامعتبر است.' }, { status: 400 });
    }
    const { slug, content, ...fields } = edit;
    const validSlug = safeSlug(slug);
    if (!validSlug) {
      return NextResponse.json(
        { ok: false, error: 'نامک فقط شامل حروف، اعداد، خط تیره و زیرخط باشد.' },
        { status: 400 },
      );
    }

    const contentDir = getContentDir();
    const filePath = pathMod.join(contentDir, `${validSlug}.md`);

    const resolvedDir = pathMod.resolve(contentDir);
    if (!pathMod.resolve(filePath).startsWith(resolvedDir)) {
      return NextResponse.json({ ok: false, error: 'مسیر نامعتبر است.' }, { status: 400 });
    }

    let existingContent = '';
    try {
      existingContent = await fs.readFile(filePath, 'utf-8');
    } catch {
      return NextResponse.json({ ok: false, error: 'پست یافت نشد.' }, { status: 404 });
    }

    let existing;
    try {
      existing = parseBlogDocument(existingContent);
    } catch {
      return NextResponse.json(
        { ok: false, error: 'فرمت مقاله قابل خواندن نیست.' },
        { status: 422 },
      );
    }
    if (content !== undefined && !content.trim() && existing.content.trim()) {
      return NextResponse.json(
        { ok: false, error: 'متن مقالهٔ موجود نمی‌تواند خالی باشد.' },
        { status: 400 },
      );
    }
    const data = { ...existing.data, ...fields };
    const newFm = writeBlogDocument({ data, content: content ?? existing.content });
    const willBePublished = fields.published === true && existing.data['published'] !== true;
    await fs.writeFile(filePath, newFm, 'utf8');

    try {
      const { query } = await import('@/lib/server/db');
      await query(
        'INSERT INTO admin_audit_log (action, user_id, user_name, details) VALUES ($1, $2, $3, $4)',
        ['content_update', admin.user.id, admin.user.email, `محتوا بروزرسانی شد: ${validSlug}`],
      );
    } catch {
      // audit log is best-effort
    }

    if (willBePublished) {
      try {
        const { broadcastPushNotification } = await import('@/lib/server/push');
        await broadcastPushNotification(
          JSON.stringify({
            title: 'مطلب جدید در جعبه ابزار فارسی',
            body: blogMetadata(validSlug, data).title,
            url: `/blog/${validSlug}`,
            icon: '/icons/icon-192.png',
            badge: '/icons/badge-72.png',
            timestamp: Date.now(),
          }),
        );
      } catch {
        // push is best-effort
      }
    }

    return NextResponse.json({ ok: true, slug: validSlug });
  } catch {
    return NextResponse.json({ ok: false, error: 'خطا در بروزرسانی پست.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const corsError = denyIfNotAdmin(request);
  if (corsError) {
    return corsError;
  }

  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status });
  }

  const limited = await enforceContentRateLimit(request, admin.user.id);
  if (limited) {
    return limited;
  }

  logApiEvent(request, { route: 'admin.content.patch', event: 'request' });

  try {
    const body = await request.json();
    const { action, slugs } = body;

    if (!action || !Array.isArray(slugs) || slugs.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'اکشن و نامک‌ها الزامی هستند.' },
        { status: 400 },
      );
    }

    if (!['publish', 'unpublish', 'delete'].includes(action)) {
      return NextResponse.json({ ok: false, error: 'اکشن نامعتبر است.' }, { status: 400 });
    }

    const contentDir = getContentDir();
    const resolvedDir = pathMod.resolve(contentDir);

    let processed = 0;
    for (const slug of slugs) {
      const validSlug = safeSlug(slug);
      if (!validSlug) {
        continue;
      }
      const filePath = pathMod.join(contentDir, `${validSlug}.md`);
      if (!pathMod.resolve(filePath).startsWith(resolvedDir)) {
        continue;
      }
      try {
        if (action === 'delete') {
          await fs.unlink(filePath);
          processed++;
          continue;
        }
        const source = await fs.readFile(filePath, 'utf8');
        const post = parseBlogDocument(source);
        const published = action === 'publish';
        if (post.data['published'] === published) {
          processed++;
          continue;
        }
        post.data['published'] = published;
        await fs.writeFile(filePath, writeBlogDocument(post), 'utf8');
        processed++;
        if (published) {
          try {
            const { broadcastPushNotification } = await import('@/lib/server/push');
            await broadcastPushNotification(
              JSON.stringify({
                title: 'مطلب جدید در جعبه ابزار فارسی',
                body: blogMetadata(validSlug, post.data).title,
                url: `/blog/${validSlug}`,
                icon: '/icons/icon-192.png',
                badge: '/icons/badge-72.png',
                timestamp: Date.now(),
              }),
            );
          } catch {
            // push is best-effort
          }
        }
      } catch {
        continue;
      }
    }

    try {
      const { query } = await import('@/lib/server/db');
      await query(
        'INSERT INTO admin_audit_log (action, user_id, user_name, details) VALUES ($1, $2, $3, $4)',
        [
          'content_update',
          admin.user.id,
          admin.user.email,
          `${action} روی ${processed} پست اعمال شد`,
        ],
      );
    } catch {
      // audit log is best-effort
    }

    return NextResponse.json({ ok: true, processed });
  } catch {
    return NextResponse.json({ ok: false, error: 'خطا در عملیات انبوه.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const corsError = denyIfNotAdmin(request);
  if (corsError) {
    return corsError;
  }

  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status });
  }

  const limited = await enforceContentRateLimit(request, admin.user.id);
  if (limited) {
    return limited;
  }

  logApiEvent(request, { route: 'admin.content.delete', event: 'request' });

  try {
    const body = await request.json();
    const { slug } = body;

    if (!slug) {
      return NextResponse.json({ ok: false, error: 'نامک الزامی است.' }, { status: 400 });
    }

    const validSlug = safeSlug(slug);
    if (!validSlug) {
      return NextResponse.json(
        { ok: false, error: 'نامک فقط شامل حروف، اعداد، خط تیره و زیرخط باشد.' },
        { status: 400 },
      );
    }

    const contentDir = getContentDir();
    const filePath = pathMod.join(contentDir, `${validSlug}.md`);

    const resolvedDir = pathMod.resolve(contentDir);
    if (!pathMod.resolve(filePath).startsWith(resolvedDir)) {
      return NextResponse.json({ ok: false, error: 'مسیر نامعتبر است.' }, { status: 400 });
    }

    await fs.unlink(filePath);

    try {
      const { query } = await import('@/lib/server/db');
      await query(
        'INSERT INTO admin_audit_log (action, user_id, user_name, details) VALUES ($1, $2, $3, $4)',
        ['content_update', admin.user.id, admin.user.email, `پست حذف شد: ${validSlug}`],
      );
    } catch {
      // audit log is best-effort
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'خطا در حذف پست.' }, { status: 500 });
  }
}
