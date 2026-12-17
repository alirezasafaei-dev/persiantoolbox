import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
import { calculateAnnualTaxBalance } from '@/features/salary/annual-tax';
import { buildToolJsonLd } from '@/lib/seo-tools';

it('keeps the annual 1405 salary exemption distinct from monthly inputs', () => {
  const tool = getToolByPathOrThrow('/tools/tax-calculator');
  const guide = readFileSync('content/blog/2026-06-23-tax-calculator.md', 'utf8');
  for (const copy of [
    guide,
    JSON.stringify(buildToolJsonLd(tool)),
    readFileSync('lib/finance-data-version.ts', 'utf8'),
  ]) {
    expect(copy).toContain('۴۸۰ میلیون تومان');
    expect(copy).not.toContain('۴۰۰ میلیون تومان');
  }
  expect(tool.content?.steps?.[0]).toContain('ناخالص');
  expect(JSON.stringify(tool.content?.faq)).toContain('۴۰ میلیون تومان');
  expect(guide).toContain('۴٬۸۰۰ میلیون ریال');
});

it.each([
  [479_999_990, 0],
  [480_000_000, 0],
  [480_000_010, 1],
  [600_000_000, 12_000_000],
])('checks ordinary annual income of %i toman', (income, tax) => {
  expect(calculateAnnualTaxBalance(income, 0).annualTax).toBeCloseTo(tax, 5);
});
