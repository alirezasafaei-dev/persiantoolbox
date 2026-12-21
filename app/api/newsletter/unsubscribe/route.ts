import { NextResponse } from 'next/server';
import { rateLimit, makeRateLimitKey } from '@/lib/server/rateLimit';
import { getNewsletterService } from '@/lib/server/newsletter-service';
import { readNewsletterAddress } from '@/lib/server/newsletter-input';
import { BadRequestError } from '@/lib/server/api-errors';

export async function POST(request: Request) {
  try {
    const rateLimitKey = makeRateLimitKey('newsletter-unsub', request);
    const rateLimitResult = await rateLimit(rateLimitKey, { limit: 5, windowMs: 300_000 });
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
        { status: 429 },
      );
    }

    const email = await readNewsletterAddress(request);

    const service = getNewsletterService();
    const result = await service.unsubscribe(email);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BadRequestError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: 'خطا در لغو عضویت.' }, { status: 500 });
  }
}
