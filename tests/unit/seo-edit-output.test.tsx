import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Headings from '@/app/(tools)/seo-tools/heading-structure-checker/ClientPage';
import Faq from '@/app/(tools)/seo-tools/faq-schema-generator/ClientPage';
import HowTo from '@/app/(tools)/seo-tools/howto-schema-generator/ClientPage';
import Business from '@/app/(tools)/seo-tools/local-business-schema-generator/ClientPage';
import Meta from '@/app/(tools)/seo-tools/meta-description-generator/ClientPage';
import Title from '@/app/(tools)/seo-tools/seo-title-analyzer/ClientPage';
import Preview from '@/app/(tools)/seo-tools/google-snippet-preview/ClientPage';
import Counter from '@/components/features/text-tools/WordCounter';
import Redirects from '@/app/(tools)/seo-tools/redirect-checker/ClientPage';

const { toast, write } = vi.hoisted(() => ({ toast: vi.fn(), write: vi.fn() }));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: toast }) }));
vi.mock('@/shared/utils/clipboard', () => ({ writeClipboardText: write }));
beforeEach(() => {
  write.mockReset().mockResolvedValue(undefined);
  toast.mockReset();
});
afterEach(cleanup);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const gen = () => click('تولید JSON-LD');
const expectGone = () => {
  expect(document.querySelector('pre')).toBeNull();
  expect(screen.queryByRole('button', { name: /کپی/ })).not.toBeInTheDocument();
};
function invalid(label: string) {
  const field = screen.getByLabelText(label);
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(field).toHaveFocus();
  expect(screen.getByRole('alert')).toBeVisible();
  expectGone();
}

describe('fresh, complete schema output', () => {
  it('escapes embedded markup for script use but returns unchanged content after JSON parsing', async () => {
    render(<Faq />);
    const answer = 'عبارت </script> و "نمونه"\nیک & دو';
    fill('سوال 1', 'نخست؟');
    fill('پاسخ سوال 1', answer);
    gen();
    const generated = document.querySelector('pre')?.textContent ?? '';
    expect(generated).not.toContain('<');
    expect(JSON.parse(generated).mainEntity[0].acceptedAnswer.text).toBe(answer);
    click(/کپی/);
    await waitFor(() => expect(toast.mock.calls[0]?.[0]).toBe('کپی شد'));
    expect(write).toHaveBeenCalledWith(generated);
    fill('سوال 1', 'بعدی؟');
    expectGone();
    gen();
    expect(JSON.parse(document.querySelector('pre')?.textContent ?? '').mainEntity[0].name).toBe(
      'بعدی؟',
    );
    click(/افزودن سوال/);
    expectGone();
    fill('سوال 2', 'دوم؟');
    gen();
    invalid('پاسخ سوال 2');
    fill('پاسخ سوال 2', 'دوم');
    gen();
    expect(JSON.parse(document.querySelector('pre')?.textContent ?? '').mainEntity).toHaveLength(2);
    click(/حذف.*2/);
    expectGone();
    expect(write).toHaveBeenCalledTimes(1);
  });
  it('requires two complete steps, points to an empty field and rebuilds edited content', () => {
    render(<HowTo />);
    fill('عنوان راهنما', 'طرز تهیه');
    fill('مرحله 1', 'شروع');
    gen();
    invalid('مرحله 2');
    expect(screen.getByRole('alert')).toHaveTextContent(/دو|۲/);
    fill('مرحله 2', 'پایان');
    gen();
    expect(button(/کپی/)).toBeEnabled();
    fill('مرحله 1', 'شروع جدید');
    expectGone();
    gen();
    expect(JSON.parse(document.querySelector('pre')?.textContent ?? '').step[0]).toMatchObject({
      text: 'شروع جدید',
      position: 1,
    });
    fill('توضیح مختصر', 'محلی');
    expectGone();
    gen();
    click('ریست');
    expectGone();
  });
  it.each([
    ['آدرس وبسایت', 'invalid-url'],
    ['شماره تلفن', 'abc'],
    ['کد پستی', '۱'],
    ['ساعات کاری', 'هرگز'],
  ])('never emits an invalid %s even after a valid business output', (field, value) => {
    render(<Business />);
    fill('نام کسب‌وکار', 'نمونه');
    gen();
    expect(button(/کپی/)).toBeEnabled();
    fill(field, value);
    expectGone();
    gen();
    invalid(field);
    fill(field, '');
    gen();
    expect(button(/کپی/)).toBeEnabled();
  });
  it('reports a rejected copy and allows retry without an optimistic success toast', async () => {
    render(<HowTo />);
    fill('عنوان راهنما', 'یک');
    fill('مرحله 1', 'دو');
    fill('مرحله 2', 'سه');
    gen();
    const value = document.querySelector('pre')?.textContent;
    write.mockRejectedValueOnce(new Error('blocked'));
    click(/کپی/);
    await waitFor(() => expect(write).toHaveBeenCalledWith(value));
    await waitFor(() => expect(toast.mock.calls.at(-1)?.[0]).toMatch(/نشد/));
    expect(toast.mock.calls.some((c) => c[0] === 'کپی شد')).toBe(false);
    click(/کپی/);
    await waitFor(() => expect(toast.mock.calls.at(-1)?.[0]).toBe('کپی شد'));
    expect(write).toHaveBeenCalledTimes(2);
  });
});

describe('editing invalidates earlier analysis', () => {
  it('clears all old descriptions even when only the optional keyword changes', () => {
    render(<Meta />);
    fill('موضوع یا عنوان صفحه', 'وام');
    click('تولید پیشنهادها');
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(3);
    fill('کلمه کلیدی اصلی', 'تغییر');
    expect(screen.queryByRole('button', { name: 'کپی' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('پیشنهادهای تمیز ۱۲۰-۱۶۰ کاراکتری');
  });
  it('requires words for a title and does not leave its old score visible', () => {
    render(<Title />);
    fill('عنوان صفحه', 'راهنمای کتاب و کارهای روزمره');
    click('تحلیل');
    expect(screen.getByText(/امتیاز/)).toBeVisible();
    fill('عنوان صفحه', '! ؟ !');
    expect(screen.queryByRole('button', { name: /کپی/ })).toBeNull();
    click('تحلیل');
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('عنوان صفحه')).toHaveAttribute('aria-invalid', 'true');
  });
  it('does not present malformed addresses as display URLs and recovers after reset', () => {
    render(<Preview />);
    fill('URL', 'not-a-url');
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('URL')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryAllByText('not-a-url')).toHaveLength(0);
    fill('URL', 'https://example.org/news');
    expect(screen.queryByRole('alert')).toBeNull();
    click('پاک کردن');
    expect(screen.getByLabelText('عنوان')).toHaveValue('');
  });
  it('accepts Persian statuses without turning empty or malformed statuses into success', () => {
    render(<Redirects />);
    fill('آدرس URL مرحله 1', 'https://example.org/a');
    fill('آدرس URL مرحله 2', 'https://example.org/b');
    fill('کد وضعیت مرحله 1', '۳۰۱');
    fill('کد وضعیت مرحله 2', '۲۰۰');
    click('تحلیل زنجیره');
    expect(screen.getByText(/تعداد پرش/)).toHaveTextContent(/تعداد پرش.*[1۱]/);
    fill('کد وضعیت مرحله 2', '');
    expect(screen.queryByText(/تعداد پرش/)).toBeNull();
    click('تحلیل زنجیره');
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('کد وضعیت مرحله 2')).toHaveFocus();
    fill('کد وضعیت مرحله 2', '200x');
    click('تحلیل زنجیره');
    expect(screen.getByRole('alert')).toBeVisible();
  });
});

describe('large local reports', () => {
  it('names each independent pager, exposes the last row and drops its position after edits', () => {
    render(<Headings />);
    const html = Array.from({ length: 51 }, (_, i) => `<h1>متن</h1><h3>ردیف ${i + 1}</h3>`).join(
      '',
    );
    fill('کد HTML صفحه', html);
    click('تحلیل ساختار');
    expect(button('قبلی، تیترها')).toBeDisabled();
    expect(button('بعدی، پرش‌های ساختاری')).toBeEnabled();
    expect(screen.queryByText('ردیف 51')).toBeNull();
    click('بعدی، تیترها');
    click('بعدی، تیترها');
    expect(screen.getByText('ردیف 51')).toBeVisible();
    expect(button('بعدی، تیترها')).toBeDisabled();
    expect(button('قبلی، پرش‌های ساختاری')).toBeDisabled();
    click('قبلی، تیترها');
    expect(screen.getByText('ردیف 50')).toBeVisible();
    fill('کد HTML صفحه', '<h1>تازه</h1>');
    expect(screen.queryByRole('region', { name: 'نتیجه' })).toBeNull();
    click('تحلیل ساختار');
    expect(screen.getByText('تازه')).toBeVisible();
    expect(screen.queryByRole('button', { name: /بعدی/ })).toBeNull();
  });
});

describe('word counter', () => {
  it.each([
    ['سلام ، دنیا ! 😊', 2],
    ['؟! ، ؛', 0],
    ['می‌روم کتاب‌ها ۱۲۳', 2],
    ['یک جمله. دوم؟', 3],
  ])('matches SEO word rules for %s', (text, count) => {
    render(<Counter />);
    fill('ورودی متن برای شمارش', text);
    expect(screen.getByText('کلمات').previousElementSibling).toHaveTextContent(
      count.toLocaleString('fa'),
    );
  });
  it('counts user-perceived characters and decimal-aware sentences', () => {
    render(<Counter />);
    fill('ورودی متن برای شمارش', '👨‍👩‍👧‍👦');
    expect(screen.getByText('کاراکترها').previousElementSibling).toHaveTextContent('۱');
    expect(screen.getByText('جملات').previousElementSibling).toHaveTextContent('۰');
    fill('ورودی متن برای شمارش', 'اندازه ۳.۱۴ است. بعدی 3.5 بود!');
    expect(screen.getByText('جملات').previousElementSibling).toHaveTextContent('۲');
  });
});
