import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AnalyticsPage from '@/app/admin/analytics/page';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows measured tool counts and distinguishes a missing copy count', async () => {
  const fetchAnalytics = vi.fn(async (url: string) => ({
    ok: true,
    json: async () => ({
      ok: true,
      range: new URL(url, 'https://persiantoolbox.ir').searchParams.get('range'),
      totalEvents: 42,
      topPaths: [{ path: '/text-tools/address-fa-to-en', views: 100 }],
      topEvents: [{ event: 'tool_run', count: 40 }],
      dailyViews: [],
      categoryBreakdown: [],
      lastUpdated: '2026-12-03T00:00:00Z',
      toolFunnel: [
        { toolId: 'address-fa-to-en', starts: 20, completions: 12, outputCopies: 7 },
        { toolId: 'date-difference', starts: 4, completions: 2, outputCopies: null },
      ],
    }),
  }));
  vi.stubGlobal('fetch', fetchAnalytics);
  render(<AnalyticsPage />);
  fireEvent.click(screen.getByRole('button', { name: '۲۸ روز اخیر' }));
  fireEvent.click(screen.getByRole('button', { name: 'شروع، تکمیل و کپی' }));

  const address = await screen.findByRole('row', { name: /address-fa-to-en/ });
  const calendar = screen.getByRole('row', { name: /date-difference/ });
  expect(
    within(address)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['address-fa-to-en', '۲۰', '۱۲', '۷']);
  expect(
    within(calendar)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['date-difference', '۴', '۲', '—']);
  expect(fetchAnalytics).toHaveBeenLastCalledWith('/api/admin/analytics?range=28d');
  expect(screen.queryByText('نرخ تبدیل', { exact: true })).not.toBeInTheDocument();
});
