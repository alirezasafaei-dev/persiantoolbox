import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import AddressPage from '@/app/(tools)/text-tools/address-fa-to-en/page';
import { convertPersianAddressToEnglish } from '@/features/text-tools/address-fa-to-en';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/components/ui/ToolPageShell', () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

it('renders a worked address example and a link to the public guide without the client form', () => {
  const html = renderToStaticMarkup(<AddressPage />);
  const document = new DOMParser().parseFromString(html, 'text/html');
  const expected = convertPersianAddressToEnglish({
    country: 'ایران',
    province: 'تهران',
    city: 'تهران',
    street: 'خیابان ولیعصر',
    plaqueNo: '۱۲',
  }).singleLine;
  expect(document.body.textContent).toContain('در کادر خیابان «خیابان ولیعصر»');
  expect(document.querySelectorAll('h1')).toHaveLength(1);
  expect(document.querySelector('p[dir="ltr"]')?.textContent).toBe(expected);
  expect(
    document.querySelector('a[href="/blog/2026-06-27-address-converter-guide"]'),
  ).not.toBeNull();
});
