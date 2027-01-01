import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { getToolByPathOrThrow } from '@/lib/tools-registry';
it.each([
  ['bank-rate-comparator', /بهترین گزینه|به‌روزرسانی می‌شوند|جدول مقایسه/],
  ['living-cost', /درآمد|پیش‌فرض تخمینی|درصد پس‌انداز/],
  ['loan-vs-investment', /توصیه|سناریوی خود را انتخاب/],
  ['rent-vs-buy', /نرخ تورم|بهترین انتخاب|ودیعه/],
] as const)('keeps instructions aligned with %s', (slug, obsolete) => {
  const page = readFileSync(`app/(tools)/tools/${slug}/page.tsx`, 'utf8');
  const tool = getToolByPathOrThrow(`/tools/${slug}`);
  expect(page + JSON.stringify(tool.content)).not.toMatch(obsolete);
});
