import { reserveIranFeed } from '../../lib/server/redis';
import { collect } from './iran-quotes';

// One scheduler invocation, no background polling, no public cache.
async function run() {
  if (process.argv.length !== 3 || process.argv[2] !== '--internal-probe') {
    console.error('Internal evaluation only. See scripts/market/README.md.');
    process.exitCode = 2;
    return;
  }
  try {
    if (!(await reserveIranFeed(true))) throw new Error('Shared reservation unavailable');
    const snapshot = await collect();
    console.log(JSON.stringify(snapshot));
    if (snapshot.quotes.length !== 2) {
      process.exitCode = 3;
    }
  } catch {
    console.error('نرخ بازار فعلاً در دسترس نیست');
    process.exitCode = 1;
  }
}
void run();
