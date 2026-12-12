import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('describes the local compression flow and points to canonical PDF tools', () => {
  const guide = readFileSync('content/blog/2026-07-26-pdf-compression-workflow-guide.md', 'utf8');
  expect(guide).toContain('خود فایل برای پردازش به سرور ارسال نمی‌شود');
  expect(guide).not.toContain('فایل PDF را آپلود کنید');
  expect(guide).not.toContain('سطح کیفیت را انتخاب کنید');
  expect(guide).toContain('](/pdf-tools/compress/compress-pdf)');
  expect(guide).toContain('](/pdf-tools/convert/pdf-to-word)');
});
