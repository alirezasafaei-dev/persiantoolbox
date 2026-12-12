import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as AdminLayoutModule from '@/app/admin/layout';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/components/ui/AdminSidebar', () => ({ default: () => <nav>Fixture navigation</nav> }));

afterEach(() => {
  router.push.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(['admin', 'editor'])(
  'renders the noindex shell for role %s without a nested head',
  async (role) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ user: { email: 'fixture@example.test', role } })),
    );
    const reactErrors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Layout = AdminLayoutModule.default;
    render(<Layout>Fixture operations</Layout>);
    expect(await screen.findByText('Fixture operations')).toBeVisible();
    expect(router.push).not.toHaveBeenCalled();
    expect(reactErrors.mock.calls.flat().join(' ')).not.toMatch(/<head>|head component/);
    expect(AdminLayoutModule).toHaveProperty('metadata.robots', { index: false, follow: false });
  },
);

it.each([
  ['ordinary user', () => Response.json({ user: { email: 'fixture@example.test', role: 'user' } })],
  ['missing session', () => Response.json({ ok: false }, { status: 401 })],
])(
  'redirects a %s to the account page without displaying the admin shell',
  async (_label, reply) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply()),
    );
    const Layout = AdminLayoutModule.default;
    render(<Layout>Fixture operations</Layout>);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/account'));
    expect(screen.queryByText('Fixture operations')).not.toBeInTheDocument();
  },
);
