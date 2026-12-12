import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AdminDashboardPage from '@/app/admin/page';

afterEach(() => vi.unstubAllGlobals());

it('distinguishes an unavailable operations report from confirmed failed checks', async () => {
  let unavailable = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url !== '/api/admin/ops') {
        return Response.json({ ok: false }, { status: 503 });
      }
      if (unavailable) {
        throw new Error('synthetic transport failure');
      }
      return Response.json({
        ok: true,
        snapshot: {
          generatedAt: '2026-12-06T14:00:00Z',
          runtime: { version: 'test-version' },
          serviceHealth: { health: { ok: true }, ready: { ok: false } },
          dependencies: { database: { ok: false } },
        },
      });
    }),
  );
  render(<AdminDashboardPage />);
  expect(await screen.findByText('آزمون ناموفق')).toBeVisible();
  expect(screen.getByText('آماده نیست')).toBeVisible();
  expect(screen.getByText('test-version')).toBeVisible();

  unavailable = true;
  fireEvent.click(screen.getByRole('button', { name: /بروزرسانی دستی/ }));
  const heading = screen.getByRole('heading', { name: 'وضعیت سلامت سیستم' });
  const card = heading.parentElement;
  if (!card) {
    throw new Error('Health card missing');
  }
  expect(await within(card).findAllByText('ناموجود')).toHaveLength(3);
  expect(screen.queryByText('آزمون ناموفق')).not.toBeInTheDocument();
  expect(screen.queryByText('test-version')).not.toBeInTheDocument();
});
