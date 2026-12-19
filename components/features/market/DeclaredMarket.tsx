import { connection } from 'next/server';
import { Suspense } from 'react';
import { declaredRates } from '@/lib/server/declared-market';
import IranMarket from './IranMarket';
import DeclaredBoard from './DeclaredBoard';

async function Rates() {
  return <DeclaredBoard rates={await declaredRates()} />;
}

export default async function DeclaredMarket() {
  await connection();
  if (process.env['IRAN_DECLARED_RATES'] !== 'true') {
    return <IranMarket />;
  }
  return (
    <Suspense fallback={<p role="status">در حال دریافت نرخ‌های بازار…</p>}>
      <Rates />
    </Suspense>
  );
}
