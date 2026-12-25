import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import SupportPage from '@/components/features/monetization/SupportPage';
import { BRAND } from '@/lib/brand';

it('offers direct Telegram support without changing the public channel or email', () => {
  render(<SupportPage />);
  const support = screen.getByRole('link', { name: /پشتیبانی تلگرام/ });
  expect(support.getAttribute('href')).toBe('https://t.me/alirezasafaeisystems');
  expect(support.getAttribute('target')).toBe('_blank');
  expect(support.getAttribute('rel')).toContain('noopener');
  expect(BRAND.telegramUrl).toBe('https://t.me/persiantoolbox');
  expect(screen.getByRole('link', { name: /ایمیل پشتیبانی/ }).getAttribute('href')).toBe(
    'mailto:alirezasafaeisystems@gmail.com',
  );
});
