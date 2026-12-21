import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import PdfToolsFarsiPage from '@/app/pdf-tools-farsi/page';
import PdfUseCasesPage from '@/app/pdf-tools/uses/page';

vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

describe('PDF use-case navigation', () => {
  it('links from the Persian PDF collection to the administrative guide', () => {
    render(<PdfToolsFarsiPage />);
    expect(
      screen.getByRole('link', { name: 'راهنمای PDF برای کارهای اداری و استخدامی' }),
    ).toHaveAttribute('href', '/pdf-tools/uses');
  });

  it('provides an image conversion and OCR path for scanned documents', () => {
    render(<PdfUseCasesPage />);
    expect(screen.getByRole('link', { name: 'تبدیل صفحه PDF به تصویر' })).toHaveAttribute(
      'href',
      '/pdf-tools/convert/pdf-to-image',
    );
    expect(screen.getByRole('link', { name: 'استخراج متن از تصویر با OCR فارسی' })).toHaveAttribute(
      'href',
      '/tools/persian-ocr',
    );
    expect(
      screen.getByRole('link', { name: 'راهنمای تشخیص PDF اسکن‌شده و بازبینی متن OCR' }),
    ).toHaveAttribute('href', '/blog/make-scanned-pdf-searchable-with-ocr');
  });
});
