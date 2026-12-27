import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ContactPage from '@/app/contact/page';
import TermsPage from '@/app/terms/page';
import Footer from '@/components/ui/Footer';
import { BRAND } from '@/lib/brand';

vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/components/ui/FooterDynamic', () => ({ default: () => null }));
vi.mock('@/lib/server/siteSettings', () => ({
  getPublicSiteSettings: async () => ({
    contactPhone: '٠٢١-۹۱۰۳۵۳۹۸',
    contactEmail: 'contact@example.invalid',
  }),
}));

it('uses complete dialable ASCII numbers in contact and footer, with support separate from the channel', async () => {
  render(
    <>
      {await ContactPage()}
      <Footer />
    </>,
  );
  const numbers = Array.from(document.querySelectorAll('a[href^="tel:"]'), (link) =>
    link.getAttribute('href'),
  );
  expect(numbers).toEqual(['tel:02191035398', 'tel:02191035398']);
  expect(screen.getByRole('link', { name: /پشتیبانی تلگرام/ })).toHaveAttribute(
    'href',
    BRAND.supportTelegramUrl,
  );
  expect(document.querySelector('main a[href^="mailto:"]')).toHaveAttribute(
    'href',
    'mailto:contact@example.invalid',
  );
});

it('distinguishes base tools from licensed files and points to receipts and support', () => {
  render(<TermsPage />);
  expect(screen.queryByText(/استفاده از ابزارهای این سایت رایگان است/)).not.toBeInTheDocument();
  expect(document.body).toHaveTextContent('۲ اعتبار');
  expect(document.body).toHaveTextContent('۱ اعتبار');
  expect(document.querySelector('a[href="/account#payment-history"]')).toBeInTheDocument();
  expect(document.querySelector('a[href="/support"]')).toBeInTheDocument();
});
