import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import PricingContent from '@/components/features/pricing/PricingContent';
import { EMPTY_PRICING_OVERRIDES, mergePricingConfig } from '@/lib/pricing/pricingConfig';

const pricing = mergePricingConfig(EMPTY_PRICING_OVERRIDES);
const rollout = vi.hoisted(() => ({ enabled: true }));
vi.mock('@/lib/pricing/annual-rollout', () => ({ isAnnualCheckoutEnabled: () => rollout.enabled }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/shared/hooks/usePricingConfig', () => ({
  usePricingConfig: () => ({ pricing }),
}));

afterEach(() => {
  rollout.enabled = true;
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it('sends exactly the visible annual amount/duration and leaves one-off credit pack monthly', async () => {
  const requests: Record<string, unknown>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input.startsWith('/api/trial')) return Response.json({ ok: false });
      if (input.startsWith('/api/auth/me'))
        return Response.json({ subscriptionState: 'verified', awaitingFulfillment: false });
      if (input === '/api/subscription/checkout') {
        requests.push(JSON.parse(String(init?.body)));
        return Response.json({ ok: false, errors: ['fixture stopped before provider'] });
      }
      throw new Error('Unexpected network request');
    }),
  );
  const user = userEvent.setup();
  render(<PricingContent />);
  await user.click(screen.getByRole('button', { name: /سالانه/ }));
  const basicTitle = pricing.plans.find((p) => p.id === 'basic')?.title;
  if (!basicTitle) throw new Error('Missing fixture plan');
  const card = screen.getByRole('heading', { name: basicTitle }).closest('.card');
  expect(card).not.toBeNull();
  expect(card).toHaveTextContent('۳۶۵ روز');
  expect(card).toHaveTextContent('تمدید دستی');
  await user.click(within(card as HTMLElement).getByRole('button'));
  await waitFor(() =>
    expect(requests).toContainEqual({
      planId: 'basic',
      billingPeriod: 'yearly',
      amountToman: 890000,
      periodDays: 365,
    }),
  );
  await screen.findByText('fixture stopped before provider');
  const packTitle = pricing.plans.find((p) => p.id === 'pack-3')?.title;
  if (!packTitle) throw new Error('Missing fixture pack');
  const pack = screen.getByRole('heading', { name: packTitle }).parentElement?.parentElement;
  expect(pack).not.toBeNull();
  expect(pack).toHaveTextContent('۳ اعتبار');
  expect(pack).toHaveTextContent('۲ اعتبار');
  expect(pack).toHaveTextContent('۱ اعتبار');
  expect(
    screen.queryByText(/۳ خروجی تمیز|امکان خرید اعتبار اضافه|تمام پردازش‌ها در مرورگر/),
  ).toBeNull();
  expect(screen.getAllByText(/اعتبار در ماه/).length).toBeGreaterThan(0);
  await user.click(within(pack as HTMLElement).getByRole('button'));
  await waitFor(() =>
    expect(requests).toContainEqual({
      planId: 'pack-3',
      billingPeriod: 'monthly',
      amountToman: 49000,
      periodDays: 30,
    }),
  );
});

it('preserves annual selection when returning from account sign-in', async () => {
  window.history.replaceState({}, '', '/pricing?billing=yearly');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ok: false })),
  );
  render(<PricingContent />);
  await waitFor(() => expect(screen.getAllByText(/پرداخت یکجا برای ۳۶۵ روز/)).toHaveLength(3));
});

it('phase one displays annual prices but makes all annual checkout actions unavailable', async () => {
  rollout.enabled = false;
  const fetchMock = vi.fn(async () => Response.json({ ok: false }));
  vi.stubGlobal('fetch', fetchMock);
  render(<PricingContent />);
  await userEvent.setup().click(screen.getByRole('button', { name: /سالانه/ }));
  const disabled = screen.getAllByRole('button', { name: 'خرید سالانه فعلاً غیرفعال است' });
  expect(disabled).toHaveLength(3);
  disabled.forEach((button) => expect(button).toBeDisabled());
  expect(fetchMock.mock.calls).toHaveLength(1);
});
