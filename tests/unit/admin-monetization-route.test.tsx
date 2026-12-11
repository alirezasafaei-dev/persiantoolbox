import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const fetchLists = vi.hoisted(() => vi.fn());
const report = {
  currency: 'IRR',
  asOf: '2026-12-06T02:00:00Z',
  window: {
    startMs: Date.parse('2026-11-07T20:30:00Z'),
    endMs: Date.parse('2026-12-05T20:30:00Z'),
  },
  result: {
    recorded_completed_with_ref: '0',
    recorded_subscription_fulfilled: '0',
    recorded_export_pack_fulfilled: '0',
    completed_with_ref_gross_irr: '0',
    completed_missing_irr: '0',
    in_window_reconciliation: '0',
  },
};

const analyticsSummary = {
  lastUpdated: null,
  totalEvents: 0,
  eventCounts: {},
  pathCounts: {},
  version: 1 as const,
};

vi.mock('@/lib/analyticsStore', () => ({
  getAnalyticsSummary: vi.fn(async () => analyticsSummary),
}));

vi.mock('@/lib/admin/monetizationApiClient', () => ({
  fetchMonetizationData: fetchLists,
  createMonetizationSlot: vi.fn(),
  updateMonetizationSlot: vi.fn(),
  deleteMonetizationSlot: vi.fn(),
  createMonetizationCampaign: vi.fn(),
  updateMonetizationCampaign: vi.fn(),
  deleteMonetizationCampaign: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchLists.mockReset();
  vi.resetModules();
});

describe('admin monetization route', () => {
  it('renders real zero with source and suppresses legacy list totals on failure', async () => {
    vi.stubEnv('FEATURE_ADMIN_MONETIZATION_ENABLED', 'true');
    fetchLists.mockResolvedValue({ slots: [], campaigns: [], error: 'unavailable' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, data: report })),
    );
    const { default: MonetizationAdminRoute } = await import('@/app/admin/monetization/page');

    render(await MonetizationAdminRoute());

    expect(screen.getByRole('heading', { name: /مدیریت درآمد و تبلیغات/ })).toBeInTheDocument();
    expect(await screen.findByText('۰ ریال')).toBeVisible();
    expect(screen.getByText(/منبع: ثبت پرداخت‌های زرین‌پال/)).toBeVisible();
    expect(screen.getByText(/خوانده‌شده در/)).toBeVisible();
    expect(screen.queryByText(/پیش‌بینی درآمد/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'تاریخچه پرداخت‌ها' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'فهرست پرداخت‌ها و اشتراک‌ها در دسترس نیست.',
    );
    expect(screen.queryByText('آخرین پرداخت‌ها')).not.toBeInTheDocument();
  });

  it('retries an unavailable report and shows partial gross separately from exact known IRR', async () => {
    vi.stubEnv('FEATURE_ADMIN_MONETIZATION_ENABLED', 'true');
    fetchLists.mockResolvedValue({
      slots: [],
      campaigns: [],
      subscriptions: [],
      payments: [],
      error: null,
    });
    const fetchFinance = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({
          ok: true,
          data: {
            ...report,
            result: {
              ...report.result,
              completed_with_ref_gross_irr: null,
              known_completed_subtotal_irr: '9007199254740993',
              recorded_completed_with_ref: '2',
              recorded_export_pack_fulfilled: '1',
            },
          },
        }),
      );
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/admin/finance') {
          return fetchFinance();
        }
        return Response.json({ ok: false }, { status: 404 });
      }),
    );
    const { default: MonetizationAdminRoute } = await import('@/app/admin/monetization/page');
    render(await MonetizationAdminRoute());
    expect(await screen.findByRole('alert')).toHaveTextContent('گزارش مالی در دسترس نیست.');
    expect(screen.queryByText('۰ ریال')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳ ریال')).toBeVisible();
    expect(screen.getByText('تحویل بستهٔ خروجی ثبت‌شده').nextElementSibling).toHaveTextContent('۱');
    expect(screen.getByText('تحویل اشتراک ثبت‌شده').nextElementSibling).toHaveTextContent('۰');
    expect(screen.getByText('ناموجود')).toBeVisible();
    expect(screen.getByText('تأیید نشده')).toBeVisible();
  });
});
