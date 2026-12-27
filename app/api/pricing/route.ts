import { NextResponse } from 'next/server';
import {
  getStrictResolvedPricing,
  PricingStorageUnavailableError,
} from '@/lib/server/pricingStorage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const pricing = await getStrictResolvedPricing();
    return NextResponse.json(
      { ok: true, pricing },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof PricingStorageUnavailableError) {
      return NextResponse.json(
        { ok: false, errors: ['PRICING_STORAGE_UNAVAILABLE'] },
        { status: 503 },
      );
    }
    return NextResponse.json({ ok: false, errors: ['INTERNAL_ERROR'] }, { status: 500 });
  }
}
