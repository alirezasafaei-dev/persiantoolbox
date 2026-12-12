import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AnalyticsPage from '@/app/admin/analytics/page';

afterEach(() => vi.unstubAllGlobals());

it('shows missing funnel counters separately from a zero returned by the server', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        ok: true,
        range: 'all',
        totalPageViews: null,
        dailyViewsAvailable: true,
        toolFunnelAvailable: true,
        toolFunnel: [
          { toolId: 'date-difference', starts: 7, completions: null, outputCopies: null },
          { toolId: 'address-fa-to-en', starts: null, completions: 0, outputCopies: null },
        ],
        topPaths: [],
        topEvents: [],
        dailyViews: [],
        categoryBreakdown: [],
        lastUpdated: null,
      }),
    ),
  );
  render(<AnalyticsPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'شروع و تکمیل ابزار' }));

  const date = within(await screen.findByRole('row', { name: /date-difference/ }));
  expect(date.getByText('۷')).toBeVisible();
  expect(date.getAllByRole('cell')[2]).toHaveTextContent('ثبت نشده');
  const address = within(screen.getByRole('row', { name: /address-fa-to-en/ }));
  expect(address.getByText('۰')).toBeVisible();
  expect(address.getAllByRole('cell')[1]).toHaveTextContent('ثبت نشده');
});
