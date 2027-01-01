import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import CheckoutNotice from '@/components/features/pricing/CheckoutNotice';
vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({ watchPurchaseTab: vi.fn() }));

it.each(['payment.zarinpal.com', 'sandbox.zarinpal.com'])(
  'sends only the merchant origin to a trusted bank link on %s',
  (host) => {
    const href = `https://${host}/pg/StartPay/A1234567890`;
    render(<CheckoutNotice notice={{ action: 'continue', href, message: 'ادامه پرداخت' }} />);
    const link = screen.getByRole('link', { name: 'ادامه پرداخت' });
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(link).toHaveAttribute('referrerpolicy', 'origin');
  },
);

it.each([
  '/account?from=pricing',
  'https://payment.zarinpal.com.evil.invalid/pg/StartPay/A1234567890',
  'https://payment.zarinpal.com/other',
])('keeps no-referrer for non-gateway link %s', (href) => {
  render(<CheckoutNotice notice={{ action: 'continue', href, message: 'ادامه' }} />);
  expect(screen.getByRole('link', { name: 'ادامه' })).toHaveAttribute('rel', 'noopener noreferrer');
});
