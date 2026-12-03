import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('next/script', () => ({ default: () => null }));
vi.mock('@/components/seo/BreadcrumbSchema', () => ({ default: () => null }));
vi.mock('@/components/ui/ToolPageShell', () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

const routes = [
  'tools/investment-calculator',
  'image-tools/image-format-converter',
  'image-tools/image-background-remover',
  'validation-tools/mobile',
  'validation-tools/bank-card',
  'validation-tools/sheba',
  'validation-tools/plate',
  'tools/insurance-calculator',
  'tools/bonus-calculator',
  'tools/severance-calculator',
  'tools/leave-calculator',
  'tools/real-purchasing-power',
  'tools/overtime-calculator',
  'tools/rent-vs-buy',
  'tools/loan-vs-investment',
  'validation-tools/persian-password',
  'tools/hash-generator',
];
const pages = import.meta.glob<{ default: () => ReactNode }>('../../app/*/*/*/page.tsx');

describe('server headings for tool routes', () => {
  it.each(routes)('renders one Persian page heading for /%s', async (path) => {
    const load = pages[`../../app/(tools)/${path}/page.tsx`];
    if (!load) throw new Error(`Missing route /${path}`);
    const { default: Page } = await load();
    const html = renderToStaticMarkup(<Page />);
    const headings = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toMatch(/[آ-ی]/);
  });
});
