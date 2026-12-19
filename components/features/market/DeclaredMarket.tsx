import { connection } from 'next/server';
import { declaredRates } from '@/lib/server/declared-market';
import IranMarket from './IranMarket';
import DeclaredBoard from './DeclaredBoard';

export default async function DeclaredMarket() {
  await connection();
  if (process.env['IRAN_DECLARED_RATES'] !== 'true') {
    return <IranMarket />;
  }
  return <DeclaredBoard rates={await declaredRates()} />;
}
