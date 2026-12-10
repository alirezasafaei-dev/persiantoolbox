import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CurrencyConverter from '@/components/features/finance/currency-converter';
import { getTierByPath, getToolByPathOrThrow } from '@/lib/tools-registry';

const market = vi.hoisted(() => ({
  available: true,
  failed: false,
  invalidRate: false,
  refresh: vi.fn(),
}));

vi.mock('@/shared/hooks/useMarketData', () => ({
  useMarketData: () => ({
    data: market.available
      ? {
          freshness: 'cached',
          timestamp: Date.UTC(2026, 11, 1),
          currencies: {
            USD: { code: 'USD', name: 'دلار آمریکا', rate: 1, change24h: 0 },
            IRR: {
              code: 'IRR',
              name: 'ریال ایران',
              rate: market.invalidRate ? 0 : 1_000_000,
              change24h: 0,
            },
            EUR: { code: 'EUR', name: 'یورو', rate: 0.9, change24h: 0 },
          },
        }
      : null,
    error: market.failed ? 'Internal network error' : null,
    loading: false,
    refresh: market.refresh,
  }),
}));

const output = () => screen.getByRole('status', { name: 'نتیجهٔ تبدیل ارز' });

beforeEach(() => {
  market.available = true;
  market.failed = false;
  market.invalidRate = false;
  market.refresh.mockClear();
});

describe('currency converter rates and units', () => {
  it('uses the quoted rial unit in both directions', () => {
    render(<CurrencyConverter />);
    expect(screen.queryByText('۱ USD = ۱۰۰٬۰۰۰ IRR')).not.toBeInTheDocument();
    expect(output()).toHaveTextContent('۱٬۰۰۰٬۰۰۰ IRR');
    fireEvent.click(screen.getByRole('button', { name: 'جابجایی ارزها' }));
    expect(output()).toHaveTextContent('۰٫۰۰۰۰۰۱ USD');
    fireEvent.change(screen.getByLabelText('مبلغ'), { target: { value: '۱٬۰۰۰٬۰۰۰' } });
    expect(output()).toHaveTextContent('۱ USD');
  });

  it('converts between two non-rial currencies using their reference rates', () => {
    render(<CurrencyConverter />);
    fireEvent.change(screen.getByLabelText('ارز مقصد'), { target: { value: 'EUR' } });
    expect(output()).toHaveTextContent('۰٫۹ EUR');
  });

  it('uses a user-entered rate during an outage and does not invent a quote', () => {
    market.available = false;
    market.failed = true;
    const { rerender } = render(<CurrencyConverter />);
    expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Internal network error/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('نرخ تبدیل دستی'), {
      target: { value: '۱٬۲۰۰٬۰۰۰' },
    });
    expect(output()).toHaveTextContent('۱٬۲۰۰٬۰۰۰ IRR');
    expect(output()).toHaveTextContent('نرخ دستی');
    market.available = true;
    market.failed = false;
    rerender(<CurrencyConverter />);
    expect(output()).toHaveTextContent('۱٬۲۰۰٬۰۰۰ IRR');
    fireEvent.click(screen.getByRole('checkbox', { name: 'استفاده از نرخ دستی' }));
    expect(output()).toHaveTextContent('۱٬۰۰۰٬۰۰۰ IRR');
  });

  it('clears the manual rate on swapping and never divides by an invalid reference rate', () => {
    market.invalidRate = true;
    render(<CurrencyConverter />);
    expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('نرخ تبدیل دستی'), { target: { value: '۱۲۳' } });
    expect(output()).toHaveTextContent('۱۲۳ IRR');
    fireEvent.click(screen.getByRole('button', { name: 'جابجایی ارزها' }));
    expect(screen.getByLabelText('نرخ تبدیل دستی')).toHaveValue('');
    expect(screen.queryByRole('status', { name: 'نتیجهٔ تبدیل ارز' })).not.toBeInTheDocument();
  });

  it('classifies live rates and local manual conversion as hybrid', () => {
    const path = '/tools/currency-converter';
    expect(getTierByPath(path)).toBe('Hybrid');
    expect(getToolByPathOrThrow(path).content?.intro).toContain('نرخ دستی');
  });
});
