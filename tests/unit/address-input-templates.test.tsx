import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddressFastInput from '@/components/features/text-tools/AddressFastInput';
import AddressTemplates from '@/components/features/text-tools/AddressTemplates';
import type { EnglishAddressOutput } from '@/features/text-tools/address-fa-to-en';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function pasteAddress(value: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'آدرس فارسی' }), { target: { value } });
}

describe('address review before filling the structured form', () => {
  it('keeps the first occurrence of a labelled field and waits for explicit confirmation', () => {
    const accept = vi.fn();
    render(<AddressFastInput onParsed={accept} />);
    expect(screen.getByRole('button', { name: 'استخراج فیلدها' })).toBeDisabled();
    pasteAddress(
      'استان: تهران، شهر: نمونه؛ شهر: دوم\nمحله: بهار, خیابان: گل، کوچه: سرو، پلاک: ۴، طبقه: ۲، واحد: ۵، کد پستی: ۰۰۰۰۰۰۰۰۰۰، نشانه: پارک',
    );
    click('استخراج فیلدها');
    expect(screen.getByText('نمونه')).toBeInTheDocument();
    expect(accept).not.toHaveBeenCalled();
    click('استفاده از فیلدهای استخراج‌شده');
    expect(accept).toHaveBeenCalledWith({
      country: 'ایران',
      province: 'تهران',
      city: 'نمونه',
      district: 'بهار',
      street: 'گل',
      alley: 'سرو',
      plaqueNo: '۴',
      floor: '۲',
      unit: '۵',
      postalCode: '۰۰۰۰۰۰۰۰۰۰',
      landmark: 'پارک',
    });
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.queryByText('استفاده از فیلدهای استخراج‌شده')).not.toBeInTheDocument();
  });

  it('fills positional fields and a plain postal code, or discards a draft without submitting', () => {
    const accept = vi.fn();
    render(<AddressFastInput onParsed={accept} />);
    pasteAddress('اول\nدوم\nسوم\n0000000000');
    click('استخراج فیلدها');
    click('استفاده از فیلدهای استخراج‌شده');
    expect(accept).toHaveBeenCalledWith(
      expect.objectContaining({
        province: 'اول',
        city: 'دوم',
        street: 'سوم',
        postalCode: '0000000000',
      }),
    );
    pasteAddress('استان: تهران');
    click('استخراج فیلدها');
    click('پاک کردن');
    expect(screen.queryByText('تهران')).not.toBeInTheDocument();
    click('ورود دقیق');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    click('ورود سریع');
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(accept).toHaveBeenCalledTimes(1);
  });
});

const sample: EnglishAddressOutput = {
  country: 'Iran',
  city: 'Sample',
  stateProvince: 'Test',
  addressLine1: 'Example St.',
  addressLine2: 'District A',
  postalCode: '0000000000',
  singleLine: 'Example St., Sample, Iran',
  mode: 'readable',
};

describe('address output formats', () => {
  it.each([
    ['فرم سفارت و ویزا', 'District: District A', 'Postal Code: 0000000000'],
    ['لاتاری', 'Address Line 2: District A', 'Zip Code: 0000000000'],
    ['خرید خارجی', 'Sample, Test', 'Iran 0000000000'],
    ['فرم UPU', 'Sample Test', 'Iran 0000000000'],
    ['خروجی خوانا', sample.singleLine, sample.singleLine],
  ])('copies the selected %s format in displayed line order', async (name, line, ending) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<AddressTemplates output={sample} />);
    click(name);
    expect(screen.getByText(line)).toBeInTheDocument();
    click('کپی کل خروجی');
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('کل خروجی کپی شد', 'success'));
    const lines = String(writeText.mock.calls[0]?.[0]).split('\n');
    expect(lines).toContain(line);
    expect(lines.at(-1)).toBe(ending);
    expect(lines).not.toContain('');
  });

  it('omits missing optional fields, copies a single line and reports clipboard denial', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<AddressTemplates output={{ ...sample, addressLine2: '', postalCode: '' }} />);
    expect(screen.queryByText(/^(District|Postal Code):/)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'کپی' }).at(1) as HTMLButtonElement);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('خط 2 کپی شد', 'success'));
    expect(writeText).toHaveBeenCalledWith('Address: Example St.');
    for (const mode of ['لاتاری', 'خرید خارجی', 'فرم UPU']) {
      click(mode);
      expect(screen.queryByText(/Zip Code|0000000000/)).not.toBeInTheDocument();
    }
    click('کپی کل خروجی');
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('کپی انجام نشد', 'error'));
    fireEvent.click(screen.getAllByRole('button', { name: 'کپی' }).at(0) as HTMLButtonElement);
    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(3));
    expect(showToast).toHaveBeenLastCalledWith('کپی انجام نشد', 'error');
  });
});
