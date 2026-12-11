import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Page from '@/app/admin/google-search-console/page';

vi.mock('@/shared/ui/charts/BarChart', () => ({ default: () => null }));
afterEach(() => vi.unstubAllGlobals());

it('shows missing current data alongside reported zero clicks in the previous window', async () => {
  const window = { startDate: '2026-11-07', endDate: '2026-12-04' };
  const responses = {
    health: { connected: true },
    performance: {
      ok: true,
      windows: { current: window, previous: window },
      totals: {
        current: null,
        previous: { clicks: 0, impressions: 12, ctr: 0, position: 8 },
        change: null,
      },
      daily: [],
      queries: [],
      pages: [],
      devices: [],
      opportunities: [],
    },
    sitemaps: { ok: true, sitemaps: [] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const action = new URL(url, 'http://localhost').searchParams.get(
        'action',
      ) as keyof typeof responses;
      return Response.json(responses[action]);
    }),
  );
  render(<Page />);
  const metrics = await screen.findByRole('region', {
    name: 'شاخص‌های عملکرد',
  });
  expect(within(metrics).getAllByText('داده موجود نیست')).toHaveLength(4);
  expect(within(metrics).getByText('قبل: ۰')).toBeInTheDocument();
  expect(within(metrics).queryByText('جدید')).not.toBeInTheDocument();
});

it.each([
  [401, 'به گزارش سرچ کنسول دسترسی ندارید.'],
  [403, 'به گزارش سرچ کنسول دسترسی ندارید.'],
  [500, 'دریافت اطلاعات Search Console ناموفق بود.'],
])('handles HTTP %i without rendering error bodies as metrics', async (status, message) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: 'Request failed' }, { status })),
  );
  render(<Page />);
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.getByText('نامشخص')).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'شاخص‌های عملکرد' })).not.toBeInTheDocument();
});

it('does not present a deprecated sitemap index count as a real metric', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (!url.endsWith('action=sitemaps')) return Response.json({ connected: true });
      return Response.json({
        ok: true,
        sitemaps: [
          {
            path: 'https://persiantoolbox.ir/sitemap.xml',
            type: 'sitemap',
            isPending: false,
            errors: 0,
            warnings: 19,
            contents: [{ type: 'web', submitted: 480, indexed: 0 }],
          },
        ],
      });
    }),
  );
  render(<Page />);
  fireEvent.click(await screen.findByRole('button', { name: 'Sitemap' }));
  expect(screen.getByText('۴۸۰')).toBeInTheDocument();
  expect(screen.queryByText('ایندکس‌شده')).not.toBeInTheDocument();
});
