import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('directs calendar readers to the separate conversion tool without promising in-page conversion', () => {
  const page = readFileSync('app/(tools)/date-tools/persian-calendar/page.tsx', 'utf8');

  expect(page).not.toContain('persian-calendar-howto');
  expect(page).toContain('href="/date-tools/shamsi-gregorian"');
  expect(page).toContain('تبدیل تاریخ شمسی و میلادی');
});
