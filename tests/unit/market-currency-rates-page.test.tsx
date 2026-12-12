import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import CurrencyRatesPage, { metadata } from '@/app/market/currency-rates/page';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

it('labels IRR as rial and describes the dashboard as a reference-rate source', () => {
  render(<CurrencyRatesPage />);

  expect(screen.getByText('IRR').parentElement).toHaveTextContent('ریال ایران');
  const dashboard = screen.getByRole('link', { name: /داشبورد بازار.*نرخ‌های مرجع/ });
  expect(dashboard).toHaveAttribute('href', '/market');
  expect(screen.getByText(/نرخ بازار آزاد ارز در ایران: در دسترس نیست/)).toBeVisible();
});

it('describes both supported rate sources in the public copy and metadata', () => {
  render(<CurrencyRatesPage />);
  const converter = screen.getByRole('link', { name: /مبدل ارز/ });

  expect(within(converter).getByText(/نرخ مرجع یا نرخ دستی/)).toBeVisible();
  expect(metadata.description).toMatch(/نرخ مرجع یا نرخ دستی/);
  const tool = getToolByPathOrThrow('/tools/currency-converter');
  expect(tool.description).toMatch(/نرخ مرجع یا نرخ دستی/);
  expect(tool.content?.intro).toMatch(/نرخ مرجع یا نرخ دستی/);
});
