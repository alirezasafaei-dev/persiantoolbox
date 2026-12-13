import { NextResponse } from 'next/server';
import { catalogReviewIsStale, parseCatalogCard } from '@/lib/ai/catalog-card';
import { getAllPosts } from '@/lib/blog';
import { isSameOrigin } from '@/lib/server/csrf';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import {
  CatalogConflict,
  listCatalogRecords,
  saveCatalogRecord,
} from '@/lib/server/discoverCatalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: Request) {
  try {
    const admin = await requireAdminFromRequest(request);
    if (!admin.ok) {
      return response({ ok: false }, admin.status);
    }
    const today = new Date().toISOString().slice(0, 10);
    const cards = (await listCatalogRecords()).map((card) => ({
      ...card,
      reviewIsStale: catalogReviewIsStale(card.reviewedOn, today),
    }));
    return response({ ok: true, cards });
  } catch {
    return response({ ok: false, error: 'STORAGE_UNAVAILABLE' }, 503);
  }
}

export async function PUT(request: Request) {
  try {
    if (!isSameOrigin(request)) {
      return response({ ok: false }, 403);
    }
    const admin = await requireAdminFromRequest(request);
    if (!admin.ok) {
      return response({ ok: false }, admin.status);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return response({ ok: false, errors: ['body'] }, 400);
    }
    const parsed = parseCatalogCard(body?.card);
    if (!parsed.ok) {
      return response({ ok: false, errors: parsed.errors }, 400);
    }
    const version = body?.version;
    if (
      typeof version !== 'number' ||
      !Number.isInteger(version) ||
      version < 0 ||
      version >= 2147483647
    ) {
      return response({ ok: false, errors: ['version'] }, 400);
    }

    const guideSlug = parsed.card.guideSlug;
    if (guideSlug && !getAllPosts().some((post) => post.slug === guideSlug)) {
      return response({ ok: false, errors: ['guideSlug'] }, 400);
    }
    const card = await saveCatalogRecord(parsed.card, version, admin.user.id);
    return response({ ok: true, card });
  } catch (error) {
    if (error instanceof CatalogConflict) {
      return response({ ok: false, error: 'CONFLICT' }, 409);
    }
    return response({ ok: false, error: 'STORAGE_UNAVAILABLE' }, 503);
  }
}
