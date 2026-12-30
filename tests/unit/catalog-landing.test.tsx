import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import Validation from '@/app/(tools)/validation-tools/page';
import Writing from '@/app/writing-tools/page';
import Business from '@/app/business-tools/page';
import { getCategoryDisplayEntries } from '@/lib/tools-registry';

vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
// The listings under test precede the async server-only SEO appendix.
vi.mock('@/components/seo/ToolSeoContent', () => ({ default: () => null }));
vi.mock('next/script', () => ({ default: () => null }));

it.each([
  ['validation-tools', Validation],
  ['writing-tools', Writing],
  ['business-tools', Business],
] as const)('links the canonical tools from %s', (id, Page) => {
  render(<Page />);
  const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  const entries = getCategoryDisplayEntries(id);
  expect(entries.length).toBeGreaterThan(0);
  for (const entry of entries) expect(links).toContain(entry.path);
  if (id === 'business-tools') {
    for (const type of ['invoice', 'proforma', 'receipt'])
      expect(links).toContain(`/business-tools/document-studio?type=${type}`);
  }
});
