import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    prefetch,
    ...props
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
  }) => (
    <a href={href} data-prefetch={prefetch} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/image', () => ({
  default: ({ src, alt, ...props }: { src: string; alt: string }) => (
    <span data-alt={alt} data-src={src} {...props} />
  ),
}));

vi.mock('@/shared/cross-site/PortfolioCTA', () => ({
  PortfolioCTA: () => <div data-testid="portfolio-cta" />,
}));

vi.mock('@/components/ui/EnamadSeal', () => ({
  default: () => <div data-testid="enamad-seal" />,
}));

vi.mock('@/components/ui/FooterDynamic', () => ({
  default: () => <div data-testid="footer-dynamic" />,
}));

vi.mock('@/lib/home-copy', () => ({
  getFooterBrandCopy: () => ({
    title: 'جعبه ابزار فارسی',
    tagline: 'ابزارهای رایگان',
    description: 'ابزار آنلاین فارسی',
  }),
}));

vi.mock(import('@/lib/siteSettings'), async (importOriginal) => {
  const settings = await importOriginal();
  return {
    ...settings,
    DEFAULT_SITE_SETTINGS: {
      ...settings.DEFAULT_SITE_SETTINGS,
      companyName: 'تست',
      contactAddress: 'آدرس',
      contactPhone: '۰۲۱۱۲۳۴۵۶۷۸',
      contactEmail: 'test@test.com',
    },
  };
});

describe('Footer', () => {
  it('provides a crawlable services link in site exploration', async () => {
    const { default: Footer } = await import('@/components/ui/Footer');
    render(<Footer />);
    expect(screen.getByText('۰۲۱۱۲۳۴۵۶۷۸').closest('a')).toHaveAttribute('href', 'tel:02112345678');
    expect(screen.getByRole('link', { name: /^خدمات$/ })).toHaveAttribute('href', '/services');
    const blog = screen.getByRole('link', { name: 'بلاگ' });
    expect(blog).toHaveAttribute('href', '/blog');
    expect(blog).toHaveAttribute('data-prefetch', 'false');
  });

  it('keeps all trust links crawlable without prefetching them', async () => {
    const { default: Footer } = await import('@/components/ui/Footer');
    render(<Footer />);
    const trust = screen.getByRole('navigation', { name: 'سایر لینک‌ها' });
    const links = within(trust).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/privacy#cookie-settings',
      '/privacy',
      '/trust',
      '/terms',
      '/about',
      '/support',
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute('data-prefetch', 'false');
    }
  });

  it('renders copyright text', async () => {
    const { default: Footer } = await import('@/components/ui/Footer');
    render(<Footer />);
    expect(screen.getAllByText(/جعبه ابزار فارسی/).length).toBeGreaterThanOrEqual(1);
  });

  it('renders tool category groups', async () => {
    const { default: Footer } = await import('@/components/ui/Footer');
    render(<Footer />);
    expect(screen.getByText(/فایل و رسانه/)).toBeDefined();
  });

  it('renders social links', async () => {
    const { default: Footer } = await import('@/components/ui/Footer');
    render(<Footer />);
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(5);
  });
});
