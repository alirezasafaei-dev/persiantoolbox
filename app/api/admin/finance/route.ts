import { readAdminFinanceReport } from '@/lib/server/admin-finance-report';
import { requireAdminFromRequest } from '@/lib/server/adminAuth';
import { isFeatureEnabled } from '@/lib/features/availability';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function financeResponse(body: object, status: number) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
  });
}

export async function GET(request: Request) {
  if (!isFeatureEnabled('admin-monetization')) {
    return financeResponse({ ok: false, reason: 'FEATURE_DISABLED' }, 404);
  }
  try {
    const admin = await requireAdminFromRequest(request);
    if (!admin.ok) {
      return financeResponse(
        { ok: false, reason: admin.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' },
        admin.status,
      );
    }
    return financeResponse({ ok: true, data: await readAdminFinanceReport(Date.now()) }, 200);
  } catch {
    return financeResponse({ ok: false, reason: 'FINANCE_UNAVAILABLE' }, 503);
  }
}
