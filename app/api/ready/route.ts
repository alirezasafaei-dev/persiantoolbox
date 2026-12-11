import { NextResponse } from 'next/server';
import { getRuntimeVersion } from '@/lib/runtime-version';
import { checkServiceReadiness } from '@/lib/server/serviceReadiness';

export const dynamic = 'force-dynamic';
const READINESS_CACHE_CONTROL = 'no-store';

export async function GET() {
  const startedAt = Date.now();
  const runtime = getRuntimeVersion();
  const { ok: ready, dependencies } = await checkServiceReadiness(runtime);

  return NextResponse.json(
    {
      status: ready ? 'ready' : 'not_ready',
      ok: ready,
      service: 'persiantoolbox',
      version: runtime.version,
      commit: runtime.commit,
      branch: runtime.branch,
      builtAt: runtime.builtAt,
      timestamp: new Date().toISOString(),
      responseMs: Date.now() - startedAt,
      dependencies,
    },
    {
      status: ready ? 200 : 503,
      headers: { 'Cache-Control': READINESS_CACHE_CONTROL },
    },
  );
}

export async function HEAD() {
  const response = await GET();
  return new NextResponse(null, { status: response.status, headers: response.headers });
}
