import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CurrencyConverter from '@/components/features/finance/currency-converter';

const snapshot = {
  freshness: 'cached',
  timestamp: Date.UTC(2026, 11, 6, 8, 30),
  currencies: {
    USD: { code: 'USD', name: 'دلار آمریکا', rate: 1 },
    IRR: { code: 'IRR', name: 'ریال ایران', rate: 12345 },
  },
};

afterEach(() => vi.unstubAllGlobals());

it('shows when the service retrieved the snapshot used for conversion', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ok: true, data: { ...snapshot, freshness: 'stale' } })),
  );
  render(<CurrencyConverter />);
  fireEvent.click(screen.getByRole('button', { name: /دریافت.*نرخ/ }));
  const label = await screen.findByText(/زمان دریافت نرخ توسط سرویس/);
  expect(label.querySelector('time')).toHaveAttribute('datetime', '2026-12-06T08:30:00.000Z');
});

it.each([
  ['live', 'نرخ مرجع تازه دریافت‌شده'],
  ['cached', 'نرخ مرجع ذخیره‌شده'],
  ['stale', 'نرخ مرجع قدیمی'],
])('labels the %s snapshot as a reference rate', async (freshness, label) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ok: true, data: { ...snapshot, freshness } })),
  );
  render(<CurrencyConverter />);
  fireEvent.click(screen.getByRole('button', { name: /دریافت.*نرخ/ }));

  expect(await screen.findByText(label)).toBeVisible();
});

it.each([
  [12345, '۱۲٬۳۴۵', '۱٬۲۳۴٫۵'],
  [2937000, '۲٬۹۳۷٬۰۰۰', '۲۹۳٬۷۰۰'],
])('round trips a reference rate of %i IRR per USD', async (rate, rial, toman) => {
  const data = {
    ...snapshot,
    currencies: { ...snapshot.currencies, IRR: { ...snapshot.currencies.IRR, rate } },
  };
  const fetch = vi.fn(async () => Response.json({ ok: true, data }));
  vi.stubGlobal('fetch', fetch);
  render(<CurrencyConverter />);
  const amount = screen.getByRole('textbox', { name: 'مبلغ' });

  expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /دریافت.*نرخ/ }));
  expect(await screen.findByText(`۱ USD = ${rial} IRR`)).toBeVisible();
  expect(fetch).toHaveBeenCalledWith('/api/market?scope=fx');
  expect(screen.getByText(`معادل ${toman} تومان`)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'جابجایی ارزها' }));
  expect(screen.getByRole('combobox', { name: 'ارز مبدأ' })).toHaveValue('IRR');
  expect(screen.queryByText(`معادل ${toman} تومان`)).not.toBeInTheDocument();
  fireEvent.change(amount, { target: { value: String(rate) } });
  expect(screen.getByText(`${rial} IRR = ۱ USD`)).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('clears the prior result and disables conversion if a rate refresh fails', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true, data: snapshot }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  render(<CurrencyConverter />);
  const refresh = screen.getByRole('button', { name: /دریافت.*نرخ/ });

  fireEvent.click(refresh);
  expect(await screen.findByText('۱ USD = ۱۲٬۳۴۵ IRR')).toBeVisible();

  fireEvent.click(refresh);
  expect(await screen.findByText('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.')).toBeVisible();
  expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).toBeNull();
  expect(screen.queryByText(/زمان دریافت نرخ توسط سرویس/)).not.toBeInTheDocument();
});

it('keeps a manually selected rate during a failed reference refresh', async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  render(<CurrencyConverter />);
  fireEvent.change(screen.getByLabelText('نرخ تبدیل دستی'), {
    target: { value: '۱٬۲۰۰٬۰۰۰' },
  });
  expect(screen.getByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).toHaveTextContent('نرخ دستی');
  expect(fetch).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /دریافت.*نرخ/ }));
  expect(await screen.findByText('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.')).toBeVisible();
  expect(screen.getByText('۱ USD = ۱٬۲۰۰٬۰۰۰ IRR')).toBeVisible();
  expect(screen.queryByText(/زمان دریافت نرخ توسط سرویس/)).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('does not restore a manual rate after the user deliberately switches back to reference rates', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ok: true, data: snapshot }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  );
  render(<CurrencyConverter />);
  fireEvent.change(screen.getByLabelText('نرخ تبدیل دستی'), {
    target: { value: '۱۲٬۴۰۰' },
  });
  const refresh = screen.getByRole('button', { name: /دریافت.*نرخ/ });
  fireEvent.click(refresh);
  fireEvent.click(await screen.findByRole('checkbox', { name: 'استفاده از نرخ دستی' }));
  expect(screen.getByText('۱ USD = ۱۲٬۳۴۵ IRR')).toBeVisible();

  fireEvent.click(refresh);
  await screen.findByText('دریافت نرخ مرجع ممکن نشد. دوباره تلاش کنید.');
  expect(screen.getByLabelText('نرخ تبدیل دستی')).toHaveValue('');
  expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).toBeNull();
});
