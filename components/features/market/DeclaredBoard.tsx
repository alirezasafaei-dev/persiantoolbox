'use client';
import { useEffect, useState } from 'react';
import type { declaredRates } from '@/lib/server/declared-market';

const labels = { dollar: 'دلار آمریکا', gold: 'هر گرم طلای ۱۸ عیار (۷۵۰)' };
export default function DeclaredBoard({
  rates,
}: {
  rates: Awaited<ReturnType<typeof declaredRates>>;
}) {
  const [clock, setClock] = useState(rates.at);
  useEffect(() => {
    const tick = () => setClock(Date.now());
    tick();
    const timer = setInterval(tick, 10000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [rates.at]);
  const now = Math.max(clock, rates.at);
  return (
    <section
      aria-label="قیمت‌های بازار ایران"
      className="space-y-3 rounded-xl border border-current/15 p-4 text-(--text-primary)"
    >
      <h2 className="text-xl font-bold">نرخ اعلامی بازار آزاد تهران</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        {(['dollar', 'gold'] as const).map((field) => {
          const item = rates[field];
          const timedLabel =
            item && now < item.freshUntil ? 'اعلام تازهٔ منبع' : 'آخرین نرخ ثبت‌شده';
          return (
            <div key={field} className="min-w-0 space-y-1">
              <dt className="font-semibold">{labels[field]}</dt>
              <dd>
                {!item || now >= item.expires ? (
                  'ناموجود'
                ) : (
                  <>
                    <strong className="text-lg">{item.toman.toLocaleString('fa-IR')} تومان</strong>
                    <p>
                      {now >= item.freshUntil ? 'به‌روز نیست · ' : ''}
                      {item.session ? 'آخرین نرخ جلسه' : timedLabel}
                    </p>
                    <p className="text-sm leading-7">
                      {item.time ? 'آخرین تغییر اعلام‌شدهٔ منبع به وقت تهران' : 'تاریخ جلسه'}{' '}
                      <bdi dir="ltr">
                        {item.date}
                        {item.time ? ` ${item.time}` : ''}
                      </bdi>
                    </p>
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="text-sm leading-7 max-sm:pr-12">
        منبع:{' '}
        <a
          className="text-primary underline"
          href="https://nerkh.jahankhahan.shop/"
          rel="noreferrer"
        >
          نرخ‌سنج
        </a>{' '}
        · زمان تغییر برای کل خوراک مشترک است و زمان جداگانهٔ هر مظنه را نشان نمی‌دهد. نرخ‌ها برای
        اطلاع‌رسانی‌اند.
      </p>
    </section>
  );
}
