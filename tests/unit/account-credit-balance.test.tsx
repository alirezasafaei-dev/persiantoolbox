import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import SubscriptionSection from '@/components/features/monetization/SubscriptionSection';

const props = {
  subscription: {
    id: 'synthetic',
    planId: 'pack-3',
    status: 'active',
    startedAt: 1,
    expiresAt: Date.now() + 86400_000,
  },
  subscriptionVerified: true,
  awaitingFulfillment: false,
  onRetrySubscription: vi.fn(),
  onRecoverPayments: vi.fn(),
  recoveryLoading: false,
  recoveryNotice: null,
  planId: 'basic',
  setPlanId: vi.fn(),
  handleCheckout: vi.fn(),
} as const;
const balance = {
  ok: true,
  planId: 'pack-3',
  monthlyUsed: 2,
  monthlyLimit: 3,
  dailyUsed: 1,
  dailyLimit: 3,
  creditsRemaining: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shows actual credits separately from the daily export count and refreshes on demand', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(balance))
    .mockResolvedValueOnce(
      Response.json({ ...balance, monthlyUsed: 3, creditsRemaining: 0, dailyUsed: 2 }),
    );
  vi.stubGlobal('fetch', fetch);
  render(<SubscriptionSection {...props} />);
  expect(await screen.findByText('۱ از ۳ اعتبار')).toBeVisible();
  expect(screen.getByText('۱ از ۳ خروجی')).toBeVisible();
  expect(screen.getByText(/قراردادها.*۲ اعتبار/)).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(
    '/api/credits/balance',
    expect.objectContaining({ cache: 'no-store' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'به‌روزرسانی اعتبار' }));
  expect(await screen.findByText('۰ از ۳ اعتبار')).toBeVisible();
  expect(screen.getByText('۲ از ۳ خروجی')).toBeVisible();
});

it.each([
  {},
  { ...balance, planId: 'trial' },
  { ...balance, creditsRemaining: -1 },
  { ...balance, monthlyUsed: 0 },
])('keeps unknown credit state distinct from zero and recovers', async (value) => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(value))
      .mockResolvedValueOnce(Response.json(balance)),
  );
  render(<SubscriptionSection {...props} />);
  expect(await screen.findByText(/مانده اعتبار قابل بررسی نیست/)).toBeVisible();
  expect(screen.queryByText('۰ از ۳ اعتبار')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'به‌روزرسانی اعتبار' }));
  expect(await screen.findByText('۱ از ۳ اعتبار')).toBeVisible();
});

it('does not request credits when the subscription check is unavailable', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(<SubscriptionSection {...props} subscriptionVerified={false} />);
  expect(fetch).not.toHaveBeenCalled();
});
