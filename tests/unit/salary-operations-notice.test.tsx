import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import OpsPage from '@/app/admin/ops/page';

const { resolveUser } = vi.hoisted(() => ({ resolveUser: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: resolveUser }));
vi.mock('@/app/admin/ops/OpsPageClient', () => ({ default: () => null }));

it.each([
  ['guest', null],
  ['invalid session', null],
  ['user', { role: 'user', email: 'fixture-user@example.test' }],
  ['editor', { role: 'editor', email: 'fixture-editor@example.test' }],
])('omits the salary notice for %s', async (_label, user) => {
  resolveUser.mockResolvedValueOnce(user);
  expect(renderToStaticMarkup(await OpsPage())).not.toContain('salary-operations-notice');
});
it('shows the data date separately from the review date for an authorized admin', async () => {
  resolveUser.mockResolvedValueOnce({ role: 'admin', email: 'fixture-admin@example.test' });
  const html = renderToStaticMarkup(await OpsPage());
  expect(html).toContain('salary-operations-notice');
  expect(html).toContain('2026-04-26');
  expect(html).toContain('2026-11-06');
});
