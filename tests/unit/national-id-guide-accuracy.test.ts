import { describe, expect, it } from 'vitest';
import { getPostBySlug } from '@/lib/blog';
import { isValidNationalId } from '@/shared/utils/validation';

describe('national ID guide', () => {
  const slug = '2026-06-17-national-id-validation-complete-guide';

  it('rejects the worked example for the same reason as the calculator', () => {
    const post = getPostBySlug(slug);
    const example = post.content.match(/نمونهٔ ساختگی `(\d{10})`/)?.[1];
    expect(example).toBeDefined();
    expect(isValidNationalId(example ?? '')).toBe(false);
    expect(post.contentHtml).toContain('رقم کنترلی مورد انتظار ۹ است');
    expect(post.contentHtml).toContain('این نمونه از نظر ساختاری نامعتبر است');
  });

  it('keeps the scope and privacy answers in the shared FAQ data only', () => {
    const post = getPostBySlug(slug);
    expect(post.faq).toHaveLength(3);
    for (const { question, answer } of post.faq) {
      expect(post.contentHtml).not.toContain(question);
      expect(post.contentHtml).not.toContain(answer);
    }
    expect(post.faq[0]?.answer).toContain('مالکیت یا هویت شخص را تأیید نمی‌کند');
    expect(post.contentHtml).toContain('href="/validation-tools/national-id"');
  });
});
