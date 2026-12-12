import { expect, it } from 'vitest';
import { getCategoryContent, getToolByPathOrThrow } from '@/lib/tools-registry';

it('describes digit conversion in both text tools guides and category metadata', () => {
  const category = getToolByPathOrThrow('/text-tools');
  const topic = getCategoryContent('text-tools');

  expect(category.description).toContain('تبدیل رقم‌های فارسی، انگلیسی و عربی');
  expect(JSON.stringify({ category, topic })).not.toContain('تبدیل عدد به حروف');
  expect(category.content?.faq?.[0]?.answer).toContain('صفرهای ابتدای شماره');
});
