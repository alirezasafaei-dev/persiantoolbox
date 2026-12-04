import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('describes the digit converter consistently in the guide and the tool route', () => {
  const page = readFileSync('app/(tools)/text-tools/number-converter/page.tsx', 'utf8');
  const guide = readFileSync('content/blog/2026-06-18-number-converter-guide.md', 'utf8');

  expect(page).not.toContain('number-converter-howto');
  expect(guide).not.toMatch(/تبدیل به حروف|حروف به عدد/);
  expect(guide).toContain('۰۰۱۲۳۴۵۶۷۸');
  expect(guide).toContain('0012345678');
  expect(guide).toContain('٠١٢٣٤٥٦٧٨٩');
});
