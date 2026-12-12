import { NextResponse } from 'next/server';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import { logApiEvent } from '@/lib/server/request-observability';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function getFilter(params: URLSearchParams, key: string): string | null {
  const value = params.get(key)?.trim() ?? '';
  return value.length > 0 ? value : null;
}

export async function GET(request: Request) {
  const admin = await requireAdminFromRequest(request);
  if (!admin.ok) {
    return NextResponse.json({ ok: false }, { status: admin.status, headers: NO_STORE });
  }

  logApiEvent(request, { route: 'admin.users.get', event: 'request' });

  const url = new URL(request.url);
  const search = getFilter(url.searchParams, 'search');
  const roleFilter = getFilter(url.searchParams, 'role');
  const subFilter = getFilter(url.searchParams, 'subscription');
  const bannedFilter = getFilter(url.searchParams, 'banned');
  const limit = Math.min(
    100,
    Math.max(1, parseInt(url.searchParams.get('limit') ?? '50', 10) || 50),
  );
  const page = Math.min(
    Math.floor(2_147_483_647 / limit),
    Math.max(0, parseInt(url.searchParams.get('page') ?? '0', 10) || 0),
  );

  if (
    (roleFilter !== null && !['admin', 'editor', 'user'].includes(roleFilter)) ||
    (subFilter !== null && !['free', 'basic', 'pro', 'trial'].includes(subFilter)) ||
    (bannedFilter !== null && !['true', 'false'].includes(bannedFilter))
  ) {
    return NextResponse.json(
      { ok: false, error: 'INVALID_USERS_FILTER' },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const { query } = await import('@/lib/server/db');
    const capability = await query<{ banned_available: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = to_regclass('users') AND attname = 'banned' AND NOT attisdropped) AS banned_available",
    );
    const bannedAvailable = capability.rows[0]?.banned_available === true;
    if (!bannedAvailable && bannedFilter !== null) {
      return NextResponse.json(
        { ok: false, error: 'ADMIN_USERS_BAN_STATUS_UNAVAILABLE' },
        { status: 409, headers: NO_STORE },
      );
    }
    const bannedColumn = bannedAvailable ? 'u.banned' : 'NULL::boolean';
    const result = await query(
      `WITH matched AS MATERIALIZED (
         SELECT u.id, u.email, u.created_at, u.role, ${bannedColumn} AS banned,
                COALESCE(s.plan_id, 'free') AS subscription,
                COALESCE(s.status, '') AS subscription_status
         FROM users u
         LEFT JOIN LATERAL (
           SELECT s.plan_id, s.status
           FROM subscriptions s
           WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > $1
           ORDER BY s.expires_at DESC, s.id DESC
           LIMIT 1
         ) s ON true
         WHERE ($2::text IS NULL OR u.email ILIKE $2)
           AND ($3::text IS NULL OR u.role = $3)
           AND ($4::boolean IS NULL OR ${bannedColumn} = $4)
           AND ($5::text IS NULL OR COALESCE(s.plan_id, 'free') = $5)
       ),
       stats AS (
         SELECT COUNT(*) AS filtered_total,
                COUNT(*) FILTER (WHERE NOT banned) AS unblocked_total,
                COUNT(*) FILTER (WHERE banned) AS banned_total,
                COUNT(*) FILTER (WHERE subscription IN ('basic', 'pro')) AS paid_total
         FROM matched
       ),
       user_page AS (
         SELECT * FROM matched ORDER BY created_at DESC, id DESC LIMIT $6 OFFSET $7
       )
       SELECT stats.*, p.*,
              CASE WHEN p.id IS NOT NULL THEN (
                SELECT COUNT(*) FROM history_entries h WHERE h.user_id = p.id
              ) END AS usage_count
       FROM stats LEFT JOIN user_page p ON true
       ORDER BY p.created_at DESC, p.id DESC`,
      [
        Date.now(),
        search === null ? null : `%${search}%`,
        roleFilter,
        bannedFilter === null ? null : bannedFilter === 'true',
        subFilter,
        limit,
        page * limit,
      ],
    );

    const first = result.rows[0];
    if (!first) {
      throw new Error('Admin users query returned no aggregate row');
    }
    const total = Number(first['filtered_total']);
    const users = result.rows
      .filter((row) => row['id'] !== null)
      .map((row) => ({
        id: String(row['id']),
        email: String(row['email']),
        createdAt: new Date(Number(row['created_at'])).toLocaleDateString('fa-IR'),
        role: String(row['role']),
        banned: row['banned'] === null ? null : Boolean(row['banned']),
        subscription: String(row['subscription']),
        subscriptionStatus: String(row['subscription_status']),
        usageCount: Number(row['usage_count']),
        lastActive: '—',
      }));

    return NextResponse.json(
      {
        users,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        bannedAvailable,
        stats: {
          total,
          active: bannedAvailable ? Number(first['unblocked_total']) : null,
          banned: bannedAvailable ? Number(first['banned_total']) : null,
          premium: Number(first['paid_total']),
        },
      },
      { headers: NO_STORE },
    );
  } catch {
    logApiEvent(request, { route: 'admin.users.get', event: 'error', status: 503 });
    return NextResponse.json(
      { ok: false, error: 'ADMIN_USERS_UNAVAILABLE' },
      { status: 503, headers: NO_STORE },
    );
  }
}
