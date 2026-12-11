import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import FunnelDashboardPage from '@/app/admin/funnel/page';

afterEach(() => vi.unstubAllGlobals());

it('shows missing counts and recorded zero separately after recovering from an outage', async () => {
  const load = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        ok: true,
        data: {
          lastUpdated: null,
          pageViews: 42,
          toolStarts: 7,
          toolCompletions: 0,
          checkoutStarts: 2,
          checkoutCompleteEvents: null,
        },
      }),
    );
  vi.stubGlobal('fetch', load);
  render(<FunnelDashboardPage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('گزارش رویدادها در دسترس نیست.');
  expect(screen.queryByText('تکمیل ابزار')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'دریافت دوباره' }));
  expect((await screen.findByText('تکمیل ابزار')).nextElementSibling).toHaveTextContent(/^۰$/);
  expect(screen.getByText('رویداد تکمیل پرداخت').nextElementSibling).toHaveTextContent(/^ناموجود$/);
  expect(screen.getByText('بازدید ثبت‌شدهٔ صفحات').nextElementSibling).toHaveTextContent(/^۴۲$/);
  expect(screen.getByRole('link', { name: 'گزارش پرداخت ثبت‌شده و تحویل اشتراک' })).toHaveAttribute(
    'href',
    '/admin/monetization',
  );
});
