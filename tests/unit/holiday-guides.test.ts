import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { lookupHoliday } from '@/features/date-tools/holidays';
const fa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!);
const months = [
  '',
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];
describe('annual holiday guides', () => {
  it.each(['2026-06-14-holiday-checker-guide', '2026-06-26-holidays-1405-guide'])(
    'matches all unique 1405 official dates in %s',
    (slug) => {
      const text = readFileSync(`content/blog/${slug}.md`, 'utf8');
      const rows = text.split('\n').filter((l) => l.startsWith('|') && /\d{4}-\d{2}-\d{2}/.test(l));
      expect(rows).toHaveLength(26);
      for (let month = 1; month <= 12; month++)
        for (let day = 1; day <= 31; day++) {
          const result = lookupHoliday('jalali', { year: 1405, month, day });
          if (result.kind !== 'known' || !result.titles.length) continue;
          const row = rows.find((l) => l.includes(result.gregorian));
          expect(row).toContain(`${fa(day)} ${months[month]}`);
          expect(row).toContain(result.titles.join('؛ '));
        }
      expect(text).toContain('۷۵ روز');
    },
  );
});
