import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { getToolWithMetadataOverride } from '@/lib/tool-metadata-overrides';

it('describes certificate examples and export formats on the canonical tool page', () => {
  const tool = getToolWithMetadataOverride('/career-tools/work-certificate');
  expect(tool.path).toBe('/career-tools/work-certificate');
  expect(tool.title).toContain('گواهی اشتغال به کار');
  expect(tool.description).toContain('نمونه متن');
  expect(tool.description).toContain('چاپ رایگان و دانلود HTML با واترمارک');
  expect(tool.description).toContain('PDF و Word با دسترسی حرفه‌ای');
});

it('publishes one breadcrumb schema for the certificate page', () => {
  const page = readFileSync('app/career-tools/work-certificate/page.tsx', 'utf8');
  expect(page.match(/<BreadcrumbSchema\b/g)).toHaveLength(1);
  expect(page).not.toContain("'@type': 'BreadcrumbList'");
});
it('explains export access before the certificate form', () => {
  const page = readFileSync('app/career-tools/work-certificate/page.tsx', 'utf8');
  const intro = page
    .slice(
      page.indexOf('aria-labelledby="work-certificate-intro"'),
      page.indexOf('<WorkCertificateForm />'),
    )
    .replace(/\s+/g, ' ');
  expect(intro).toMatch(/چاپ رایگان است/);
  expect(intro).toMatch(/فایل\s+HTML رایگان با واترمارک/);
  expect(intro).toMatch(/PDF و Word\s+به دسترسی حرفه‌ای نیاز دارد/);
});
