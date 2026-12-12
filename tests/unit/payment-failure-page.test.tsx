import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PaymentFailurePage from '@/app/payments/failure/page';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: async () => ({ id: 'test-user' }) }));
vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

it('displays the resolved gateway return message and keeps recovery links', async () => {
  const page = await PaymentFailurePage({
    searchParams: Promise.resolve({ error: 'تأیید پرداخت ناموفق' }),
  });
  render(page);

  expect(screen.getByText('تأیید پرداخت ناموفق')).toBeVisible();
  expect(screen.getByRole('link', { name: 'پیگیری در حساب' })).toHaveAttribute('href', '/account');
  expect(screen.getByText(/اگر مبلغ از حساب بانکی شما کسر شده/)).toBeVisible();
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).not.toContain(
    '/pricing',
  );
  expect(screen.getByRole('link', { name: 'صفحه پشتیبانی' })).toHaveAttribute('href', '/support');
});

it.each([{}, { error: ['one', 'two'] }, { error: ' ' }, { error: 'fixture-private-text' }])(
  'uses the default message when no single error message is provided',
  async (searchParams) => {
    render(await PaymentFailurePage({ searchParams: Promise.resolve(searchParams) }));

    expect(screen.getByRole('heading', { name: 'وضعیت پرداخت تأیید نشد' })).toBeVisible();
    expect(screen.getByText('نتیجهٔ این پرداخت قابل تأیید نیست.')).toBeVisible();
    expect(screen.queryByText('fixture-private-text')).toBeNull();
  },
);
