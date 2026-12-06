import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CurrencyConverter from '@/components/features/finance/currency-converter';

const snapshot = {
  freshness: 'cached',
  currencies: {
    USD: { code: 'USD', name: 'دلار آمریکا', rate: 1 },
    IRR: { code: 'IRR', name: 'ریال ایران', rate: 12345 },
  },
};

afterEach(() => vi.unstubAllGlobals());

it('fetches rates by request and converts rial and toman locally without rounding to whole toman', async () => {
  const fetch = vi.fn(async () => Response.json({ ok: true, data: snapshot }));
  vi.stubGlobal('fetch', fetch);
  render(<CurrencyConverter />);
  const convert = screen.getByRole('button', { name: 'تبدیل کن' });
  const amount = screen.getByRole('spinbutton', { name: 'مبلغ' });

  expect(convert).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'دریافت نرخ مرجع' }));
  await waitFor(() => expect(convert).toBeEnabled());
  expect(fetch).toHaveBeenCalledWith('/api/market');
  fireEvent.click(convert);
  expect(screen.getByText('۱ USD = ۱٬۲۳۴٫۵ تومان')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'جابجایی ارزها' }));
  expect(screen.getByRole('combobox', { name: 'ارز مبدأ' })).toHaveValue('IRR');
  expect(screen.queryByText('۱ USD = ۱٬۲۳۴٫۵ تومان')).not.toBeInTheDocument();
  fireEvent.change(amount, { target: { value: '12345' } });
  fireEvent.click(convert);
  expect(screen.getByText('۱۲٬۳۴۵ IRR = ۱ USD')).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('clears the prior result and disables conversion if a rate refresh fails', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true, data: snapshot }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  render(<CurrencyConverter />);
  const refresh = screen.getByRole('button', { name: 'دریافت نرخ مرجع' });
  const convert = screen.getByRole('button', { name: 'تبدیل کن' });

  fireEvent.click(refresh);
  await waitFor(() => expect(convert).toBeEnabled());
  fireEvent.click(convert);
  expect(screen.getByText('۱ USD = ۱٬۲۳۴٫۵ تومان')).toBeVisible();

  fireEvent.click(refresh);
  expect(await screen.findByText('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.')).toBeVisible();
  expect(convert).toBeDisabled();
  expect(screen.queryByText('۱ USD = ۱٬۲۳۴٫۵ تومان')).not.toBeInTheDocument();
});
