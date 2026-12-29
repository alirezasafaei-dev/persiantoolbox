import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BankCardValidator from '@/components/features/validation-tools/BankCardValidator';
import ShebaValidator from '@/components/features/validation-tools/ShebaValidator';
import NationalIdValidator from '@/components/features/validation-tools/NationalIdValidator';
import PostalCodeValidator from '@/components/features/validation-tools/PostalCodeValidator';
import MobileValidator from '@/components/features/validation-tools/MobileValidator';
import PlateValidator from '@/components/features/validation-tools/PlateValidator';
import {
  isValidCardNumber,
  isValidIranianPlate,
  isValidIranianPostalCode,
  normalizeIranianMobile,
} from '@/shared/utils/validation';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: toast }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
const fa = (s: string) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d);
const ar = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)] ?? d);
const card = `4${'1'.repeat(15)}`,
  national = '0012345679',
  iban = 'IR339990000001234567890123',
  code = '1234567890',
  mobile = '09000000000';
const copy = () => screen.getByRole('button', { name: /کپی مقدار|کپی شد/ });

describe('one canonical value drives validity, display and clipboard', () => {
  for (const { View, label, valid, invalid, masked } of [
    {
      View: BankCardValidator,
      label: 'شماره کارت ۱۶ رقمی',
      valid: card,
      invalid: ['0'.repeat(16), `x${card}`, `${card}7`, `${card.slice(0, -1)}2`],
      masked: true,
    },
    {
      View: ShebaValidator,
      label: 'شبا (IR)',
      valid: iban,
      invalid: [
        `${iban}7`,
        `GB${iban.slice(2)}`,
        `${iban.slice(0, 4)}x${iban.slice(4)}`,
        `${iban.slice(0, -1)}7`,
      ],
      masked: true,
    },
    {
      View: PostalCodeValidator,
      label: 'کدپستی ۱۰ رقمی',
      valid: code,
      invalid: [`${code}1`, `${code.slice(0, 5)}X${code.slice(5)}`, '2'.repeat(10), '0'.repeat(10)],
    },
    {
      View: NationalIdValidator,
      label: 'کد ملی ۱۰ رقمی',
      valid: national,
      invalid: [`x${national}`, `${national}7`, '1'.repeat(10), `${national.slice(0, 9)}3`],
      masked: true,
    },
    {
      View: MobileValidator,
      label: 'موبایل ایران',
      valid: mobile,
      invalid: [`${mobile}9`, `x${mobile}`, `+98${mobile}`, `98${mobile}`],
    },
  ]) {
    it(label, async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      render(<View />);
      const field = screen.getByLabelText<HTMLInputElement>(label);
      for (const input of [valid, fa(valid), ar(valid)]) {
        fireEvent.change(field, { target: { value: input } });
        expect(field.value.replace(/[\s-]/g, '')).toBe(valid);
        expect(screen.getByText('معتبر')).toBeVisible();
        expect(screen.queryByText(/هر ۱۰ رقم/)).not.toBeInTheDocument();
        expect(field).not.toHaveAttribute('aria-invalid', 'true');
        if (masked) {
          fireEvent.click(screen.getByRole('button', { name: 'مخفی' }));
          expect(field).toHaveAttribute('type', 'password');
          expect(field).toHaveValue(valid);
          fireEvent.click(screen.getByRole('button', { name: 'نمایش' }));
        }
        expect(copy()).toBeEnabled();
        fireEvent.click(copy());
        await waitFor(() => expect(toast).toHaveBeenLastCalledWith('کپی شد', 'success'));
        expect(writeText).toHaveBeenLastCalledWith(valid);
        toast.mockClear();
      }
      expect(writeText).toHaveBeenCalledTimes(3);
      for (const raw of invalid) {
        fireEvent.change(field, { target: { value: raw } });
        expect(field).toHaveAttribute('aria-invalid', 'true');
        expect(field).toHaveAccessibleDescription(/[آ-ی]/);
        expect(screen.queryByText('معتبر')).not.toBeInTheDocument();
        expect(screen.queryByText('کپی شد')).not.toBeInTheDocument();
        expect(copy()).toBeDisabled();
        fireEvent.click(copy());
        if (raw.includes('x') || raw.includes('X'))
          expect(field.value.toLowerCase()).toContain('x');
        if (raw === `${valid}7` || raw === `${valid}1` || raw === `${valid}9`)
          expect(field.value.replace(/[\s-]/g, '')).toBe(raw);
      }
      expect(writeText).toHaveBeenCalledTimes(3);
    });
  }
  it.each(['+98', '0098', '98', '0', ''])(
    'normalizes the mobile prefix "%s" once for display and copy',
    async (prefix) => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      render(<MobileValidator />);
      const number = fa(prefix + mobile.slice(1));
      expect(normalizeIranianMobile(number)).toBe(mobile);
      const input = screen.getByLabelText<HTMLInputElement>('موبایل ایران');
      fireEvent.change(input, { target: { value: number } });
      expect(input.value.replace(/[\s-]/g, '')).toBe(mobile);
      fireEvent.click(copy());
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(mobile));
    },
  );
  it('preserves a bare 98 prefix when entering the number character by character', async () => {
    const user = userEvent.setup();
    render(<MobileValidator />);
    const input = screen.getByLabelText<HTMLInputElement>('موبایل ایران');
    await user.type(input, `98${mobile.slice(1)}`);
    expect(input.value.replace(/[\s-]/g, '')).toBe(mobile);
    await user.click(copy());
    expect(await navigator.clipboard.readText()).toBe(mobile);
    await user.clear(input);
    await user.type(input, `98${'0'.repeat(8)}`);
    await user.tab();
    expect(input.value.replace(/[\s-]/g, '')).toBe(`098${'0'.repeat(8)}`);
    await user.click(copy());
    expect(await navigator.clipboard.readText()).toBe(`098${'0'.repeat(8)}`);
  });
  it('keeps an explicit IR on a pasted 24 digit body and never supplies one to an unrelated country code', async () => {
    const user = userEvent.setup();
    render(<ShebaValidator />);
    const input = screen.getByLabelText<HTMLInputElement>('شبا (IR)');
    expect(input).toHaveValue('');
    await user.click(input);
    await user.paste(fa(iban.slice(2)));
    expect(input.value.replace(/\s+/g, '')).toBe(iban);
    await user.click(copy());
    expect(await navigator.clipboard.readText()).toBe(iban);
    await user.clear(input);
    await user.type(input, `GB${iban.slice(2)}`);
    expect(input.value.replace(/\s+/g, '')).toBe(`GB${iban.slice(2)}`);
    expect(copy()).toBeDisabled();
    await user.clear(input);
    expect(input).toHaveValue('');
    expect(screen.queryByText('نامعتبر')).toBeNull();
  });
  it('rejects repeated zero and malformed fields even when their remaining digits pass', () => {
    expect(isValidCardNumber('0'.repeat(16))).toBe(false);
    for (const bad of ['12345x67890', '12345--67890', '-1234567890', '1234567890-', '1234-567890'])
      expect(isValidIranianPostalCode(bad)).toBe(false);
    expect(isValidIranianPostalCode('12345 67890')).toBe(true);
    for (const bad of ['-09000000000', '+9809000000000', '+98abc9000000000', '0000989000000000'])
      expect(normalizeIranianMobile(bad)).toBeNull();
    expect(isValidIranianPostalCode('۱۲۳۴۵-۶۷۸۹۰')).toBe(true);
    for (const s of [
      '00ب00000',
      '12ب34500',
      '12ب00067',
      '00ب34567',
      'IR12ب34567IR',
      '12ب34567IRIR',
    ])
      expect(isValidIranianPlate(s)).toBe(false);
    for (const s of ['12ب34567', '۱۲ ب ۳۴۵ ایران ۶۷', '12الف34567'])
      expect(isValidIranianPlate(s)).toBe(true);
  });
  it('limits plate feedback to structural validation and preserves category letters', () => {
    render(<PlateValidator />);
    const input = screen.getByLabelText('فرمت پلاک ایران');
    fireEvent.change(input, { target: { value: '12ب34500' } });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(input, { target: { value: '12الف34567' } });
    expect(screen.getByText('معتبر')).toBeVisible();
    expect(screen.getByText(/استعلام/)).toBeInTheDocument();
  });
  it('does not claim success or leave a temporary input when fallback copy fails', async () => {
    vi.stubGlobal('navigator', {});
    const original = Object.getOwnPropertyDescriptor(document, 'execCommand');
    try {
      const execCommand = vi.fn().mockReturnValue(false);
      Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
      render(<BankCardValidator />);
      const field = screen.getByLabelText('شماره کارت ۱۶ رقمی');
      fireEvent.change(field, { target: { value: card } });
      for (const action of ['returns false', 'throws']) {
        if (action === 'throws')
          execCommand.mockImplementationOnce(() => {
            throw Error('denied');
          });
        copy().focus();
        fireEvent.click(copy());
        await waitFor(() => expect(toast).toHaveBeenLastCalledWith('کپی انجام نشد', 'error'));
        expect(document.querySelector('textarea')).toBeNull();
        expect(screen.queryByText('کپی شد')).not.toBeInTheDocument();
        expect(copy()).toHaveFocus();
        toast.mockClear();
      }
    } finally {
      if (original) Object.defineProperty(document, 'execCommand', original);
      else Reflect.deleteProperty(document, 'execCommand');
    }
  });
  it('does not retain an old success message after editing during a pending write', async () => {
    let finish = () => {};
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<PostalCodeValidator />);
    const input = screen.getByLabelText('کدپستی ۱۰ رقمی');
    fireEvent.change(input, { target: { value: code } });
    fireEvent.click(copy());
    expect(writeText).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { value: '123' } });
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(copy()).toBeDisabled();
    expect(screen.queryByText('کپی شد')).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalledWith('کپی شد', 'success');
  });
});
