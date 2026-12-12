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
      totalPageViews: 42,
      toolFunnelAvailable: true,
      dailyViewsAvailable: true,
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
  fireEvent.click(screen.getByRole('button', { name: 'شروع و تکمیل ابزار' }));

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
  ).toEqual(['date-difference', '۴', '۲', 'ثبت نشده']);
  expect(fetchAnalytics).toHaveBeenLastCalledWith('/api/admin/analytics?range=28d');
  expect(screen.queryByText('نرخ تبدیل', { exact: true })).not.toBeInTheDocument();

  const createObjectURL = vi.fn((_blob: Blob) => 'blob:analytics-fixture');
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL = createObjectURL;
      static override revokeObjectURL = vi.fn();
    },
  );
  const anchorClick = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'خروجی CSV' }));
    const blob = createObjectURL.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    if (!blob) {
      throw new Error('CSV download did not create a blob');
    }

    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(csv).toContain(
      'Range,28d UTC\nTool,Starts,Completions,Output Copies\naddress-fa-to-en,20,12,7\ndate-difference,4,2,',
    );
  } finally {
    anchorClick.mockRestore();
  }
});
