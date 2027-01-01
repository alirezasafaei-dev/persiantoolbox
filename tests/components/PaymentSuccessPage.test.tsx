// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PaymentSuccessPage from '@/app/payments/success/page';

const query = vi.hoisted(() => vi.fn());
const user = vi.hoisted(() => vi.fn(async () => ({ id: 'fixture-user' }) as { id: string } | null));
vi.mock('@/lib/server/db', () => ({ query }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: user }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));
vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

it('shows a completed receipt when the account purchase is fulfilled', async () => {
  query.mockResolvedValueOnce({
    rows: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        status: 'completed',
        plan_id: 'pack-3',
        delivered: true,
        active: true,
      },
    ],
  });
  render(
    await PaymentSuccessPage({
      searchParams: Promise.resolve({ paymentId: '10000000-0000-4000-8000-000000000001' }),
    }),
  );
  expect(screen.getByText('پرداخت موفق بود!', { exact: true })).toBeVisible();
  expect(screen.getByText('بستهٔ خروجی در حساب شما فعال است.')).toBeVisible();
  expect(screen.getByText('10000000-0000-4000-8000-000000000001', { exact: true })).toBeVisible();
  const [sql] = query.mock.lastCall ?? [];
  expect(sql).toContain('delivery.delivered');
  expect(sql).toContain('s.user_id = p.user_id');
  expect(sql).toContain("s.plan_id = p.metadata->>'planId'");
  expect(query).toHaveBeenLastCalledWith(expect.stringContaining('p.user_id = $2'), [
    '10000000-0000-4000-8000-000000000001',
    'fixture-user',
    expect.any(Number),
  ]);
});

it('shows the server-confirmed amount and 30-day duration on a monthly pack receipt', async () => {
  const id = '10000000-0000-4000-8000-000000000006';
  query.mockResolvedValueOnce({
    rows: [
      {
        id,
        status: 'completed',
        plan_id: 'pack-3',
        delivered: true,
        active: true,
        amount_toman: 49000,
        billing_period: 'monthly',
        period_days: 30,
      },
    ],
  });
  render(await PaymentSuccessPage({ searchParams: Promise.resolve({ paymentId: id }) }));
  expect(screen.getByText(/۳۰ روز/)).toBeVisible();
  expect(screen.getByText(/۴۹٬۰۰۰ تومان/)).toBeVisible();
});

it('offers a safe status check when no fulfilled purchase is found', async () => {
  query.mockResolvedValueOnce({ rows: [] });
  render(
    await PaymentSuccessPage({
      searchParams: Promise.resolve({ paymentId: '10000000-0000-4000-8000-000000000002' }),
    }),
  );
  expect(screen.queryByText('پرداخت موفق بود!', { exact: true })).toBeNull();
  expect(screen.queryByText('10000000-0000-4000-8000-000000000002', { exact: true })).toBeNull();
  expect(screen.getByRole('link', { name: 'پیگیری در حساب' })).toHaveAttribute('href', '/account');
});

it('distinguishes confirmed payment from outstanding delivery and offers no buy link', async () => {
  const id = '10000000-0000-4000-8000-000000000003';
  query.mockResolvedValueOnce({
    rows: [{ id, status: 'completed', plan_id: 'basic', delivered: false, active: false }],
  });
  render(await PaymentSuccessPage({ searchParams: Promise.resolve({ paymentId: id }) }));
  expect(screen.getByText('پرداخت موفق بود!')).toBeVisible();
  expect(screen.getByText(/تحویل اشتراک هنوز تأیید نشده/)).toBeVisible();
  expect(screen.queryByRole('link', { name: 'شروع استفاده' })).toBeNull();
  expect(screen.getByRole('link', { name: 'صفحه پشتیبانی' })).toHaveAttribute('href', '/support');
});

it('shows a safe unknown state on database failure', async () => {
  query.mockRejectedValueOnce(new Error('fixture unavailable'));
  render(
    await PaymentSuccessPage({
      searchParams: Promise.resolve({ paymentId: '10000000-0000-4000-8000-000000000004' }),
    }),
  );
  expect(screen.getByText('وضعیت پرداخت تأیید نشد')).toBeVisible();
  expect(screen.getByText(/دوباره پرداخت نکنید/)).toBeVisible();
});

it('redirects guests to account without looking up any payment', async () => {
  query.mockClear();
  user.mockResolvedValueOnce(null);
  await expect(
    PaymentSuccessPage({
      searchParams: Promise.resolve({ paymentId: '10000000-0000-4000-8000-000000000005' }),
    }),
  ).rejects.toThrow('/account');
  expect(query).not.toHaveBeenCalled();
});

it('skips the database lookup for a malformed payment ID', async () => {
  query.mockClear();
  render(await PaymentSuccessPage({ searchParams: Promise.resolve({ paymentId: 'invalid-id' }) }));
  expect(screen.getByText('وضعیت پرداخت تأیید نشد', { exact: true })).toBeVisible();
  expect(query).not.toHaveBeenCalled();
});
