import { connection } from 'next/server';
import { Suspense } from 'react';
import { beginDeclaredRates, type declaredRates } from '@/lib/server/declared-market';
import IranMarket from './IranMarket';
import DeclaredBoard from './DeclaredBoard';

async function Rates({ result }: { result: ReturnType<typeof declaredRates> }) {
  return <DeclaredBoard rates={await result} />;
}

export default async function DeclaredMarket() {
  await connection();
  if (process.env['IRAN_DECLARED_RATES'] !== 'true') {
    return <IranMarket />;
  }
  const { pending, result } = await beginDeclaredRates();
  if (!pending) {
    return <DeclaredBoard rates={await result} />;
  }
  return (
    <Suspense
      fallback={
        <>
          <p role="status">در حال دریافت نرخ‌های بازار…</p>
          <noscript>برای دیدن نتیجه، چند ثانیه بعد صفحه را دوباره بارگذاری کنید.</noscript>
        </>
      }
    >
      <Rates result={result} />
    </Suspense>
  );
}
