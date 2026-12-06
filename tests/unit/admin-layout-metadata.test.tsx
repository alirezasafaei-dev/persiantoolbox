import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as AdminLayoutModule from '@/app/admin/layout';

vi.mock('next/navigation', () => {
  const router = { push: vi.fn() };
  return { useRouter: () => router };
});
vi.mock('@/components/ui/AdminSidebar', () => ({ default: () => <nav>Fixture navigation</nav> }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('declares noindex on the route and renders the authenticated shell without a nested head', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ user: { email: 'admin@example.test', role: 'admin' } })),
  );
  const reactErrors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const Layout = AdminLayoutModule.default;
  render(<Layout>Fixture operations</Layout>);
  expect(await screen.findByText('Fixture operations')).toBeVisible();
  expect(reactErrors.mock.calls.flat().join(' ')).not.toMatch(/<head>|head component/);
  expect(AdminLayoutModule).toHaveProperty('metadata.robots', { index: false, follow: false });
});
