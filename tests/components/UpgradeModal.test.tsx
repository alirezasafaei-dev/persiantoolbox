import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import UpgradeModal from '@/components/UpgradeModal';
import ExportUpgradeModal from '@/components/features/pricing/UpgradeModal';

vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  watchPurchaseTab: vi.fn(),
  useSubscriptionStatus: () => ({ isPremium: false }),
}));

vi.mock('@/shared/hooks/usePricingConfig', async () => {
  const { mergePricingConfig, EMPTY_PRICING_OVERRIDES } =
    await import('@/lib/pricing/pricingConfig');
  return {
    usePricingConfig: () => ({
      pricing: mergePricingConfig(EMPTY_PRICING_OVERRIDES),
      loading: false,
      error: null,
    }),
  };
});

vi.mock('@/shared/analytics/events', () => ({
  trackExportFunnel: vi.fn(),
  ANALYTICS_EVENTS: { CHECKOUT_START: 'checkout_start' },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('UpgradeModal', () => {
  it('renders when open', () => {
    render(<UpgradeModal isOpen onClose={vi.fn()} remainingUses={3} resetTime="فردا" />);
    expect(screen.getByRole('dialog', { name: /ارتقای حساب/ })).toBeDefined();
  });

  it('keeps checkout disabled when the feature is off', () => {
    vi.stubEnv('FEATURE_CHECKOUT_ENABLED', 'false');
    render(<UpgradeModal isOpen onClose={vi.fn()} remainingUses={0} resetTime="فردا" />);
    expect(screen.getByRole('button', { name: /ارتقا به پایه/ })).toBeDisabled();
  });

  it('does not render when closed', () => {
    render(<UpgradeModal isOpen={false} onClose={vi.fn()} remainingUses={3} resetTime="فردا" />);
    expect(screen.queryByText(/ارتقا/)).toBeNull();
  });

  it('calls onClose when close button clicked', () => {
    const onClose = vi.fn();
    render(<UpgradeModal isOpen onClose={onClose} remainingUses={3} resetTime="فردا" />);
    fireEvent.click(screen.getByRole('button', { name: /بستن/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders upgrade buttons', () => {
    render(<UpgradeModal isOpen onClose={vi.fn()} remainingUses={3} resetTime="فردا" />);
    expect(screen.getByText(/ارتقا به پایه/)).toBeDefined();
    expect(screen.getByText(/ارتقا به حرفه‌ای/)).toBeDefined();
  });
});

describe.each([
  {
    name: 'usage quota',
    modal: () => <UpgradeModal isOpen onClose={vi.fn()} remainingUses={0} resetTime="فردا" />,
    checkoutButton: /ارتقا به پایه/,
  },
  {
    name: 'professional export',
    modal: () => <ExportUpgradeModal product="business" onClose={vi.fn()} />,
    checkoutButton: /اشتراک پایه/,
  },
])('$name checkout', ({ modal, checkoutButton }) => {
  beforeEach(() => {
    vi.stubEnv('FEATURE_CHECKOUT_ENABLED', 'true');
  });
  it.each([
    [409, 'PAYMENT_FOLLOWUP_REQUIRED'],
    [503, 'PAYMENT_STATUS_UNAVAILABLE'],
  ])('directs the user to account follow-up after response %i', async (status, code) => {
    const message = 'وضعیت پرداخت را در حساب پیگیری کنید.';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/auth/me?include=subscription'
          ? Response.json({ ok: true, subscriptionState: 'verified', awaitingFulfillment: false })
          : Response.json({ ok: false, code, errors: [message] }, { status }),
      ),
    );

    render(modal());
    fireEvent.click(screen.getByRole('button', { name: checkoutButton }));

    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/subscription/checkout',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('link', { name: /پیگیری پرداخت/ })).toHaveAttribute('href', '/account');
    expect(screen.getByRole('button', { name: checkoutButton })).toBeDisabled();
  });
});
