import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('links the date calculator to the project and HR counting guide', () => {
  const page = readFileSync('app/(tools)/date-tools/date-difference/page.tsx', 'utf8');
  expect(page).toContain('href="/blog/calculate-date-difference-for-projects-and-hr"');
});
