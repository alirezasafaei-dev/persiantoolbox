import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ExtractInfo from '@/components/features/text-tools/ExtractInfo';
import AddressFaToEnTool from '@/components/features/text-tools/AddressFaToEnTool';
import AddressFastInput from '@/components/features/text-tools/AddressFastInput';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: toast }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const write = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('extracting values without changing their meaning', () => {
  it('copies the exact signed values including zeros, grouping and Unicode decimals and reports every row once', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<ExtractInfo />);
    const amounts = ['-27.50', '+009', '−۲٬۳۴۵٫۷۵', '۰۰۴۲', '٠٫٠٥', '-۱٢٫۵۰', '3,456.78'];
    write('متن ورودی', `${amounts.join('، ')}، -27.50.`);
    expect(screen.getByText('7 مورد یافت شد')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(amounts.length);
    for (const amount of amounts) {
      const row = screen.getByText(amount, { exact: true }).parentElement;
      if (!row) throw Error('Missing number row');
      fireEvent.click(within(row).getByRole('button', { name: 'کپی' }));
      await waitFor(() => expect(toast).toHaveBeenLastCalledWith('کپی شد', 'success'));
      expect(writeText).toHaveBeenLastCalledWith(amount);
      toast.mockClear();
    }
    write('متن ورودی', '');
    expect(screen.queryByText(/مورد یافت شد/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'کپی' })).toBeNull();
  });
  it('does not count digits inside email, URL or phone twice and trims only outside punctuation', () => {
    render(<ExtractInfo />);
    const url = 'https://example.invalid/part(2)?a=3&b=4';
    const items = [
      'local42@example.invalid',
      url,
      '+۹۸۹۰۰۰۰۰۰۰۰۰',
      '٠٩٠٠٠٠٠٠٠٠٠',
      '00989000000000',
      '02100000000',
      '42',
    ];
    write('متن ورودی', `${items.join(', ')}.`);
    for (const item of items) expect(screen.getByText(item, { exact: true })).toBeVisible();
    expect(screen.getByText('7 مورد یافت شد')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(7);
    write('متن ورودی', '(https://example.invalid/part(2))، https://example.invalid/new.');
    expect(screen.getByText('https://example.invalid/part(2)')).toBeVisible();
    expect(screen.getByText('https://example.invalid/new')).toBeVisible();
  });
  it('copies a grouped international mobile as a single value without reclassifying the groups', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<ExtractInfo />);
    for (const mobile of [
      '+98 900 000 0000',
      '+۹۸ ۹۰۰ ۰۰۰ ۰۰۰۰',
      '٠٩٠٠-٠٠٠-٠٠٠٠',
      '0098 900 000 0000',
    ]) {
      write('متن ورودی', `شماره تماس ${mobile}،`);
      expect(screen.getByText('1 مورد یافت شد')).toBeVisible();
      const row = screen.getByText(mobile, { exact: true }).closest('.card');
      if (!(row instanceof HTMLElement)) throw Error('Missing phone group');
      expect(within(row).getByText(/شماره تلفن/)).toBeVisible();
      click('کپی');
      await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(mobile));
    }
  });
  it('never classifies a prefix of a longer value as a complete phone number', () => {
    render(<ExtractInfo />);
    write('متن ورودی', '090000000001 009890000000001');
    expect(screen.getByText('090000000001')).toBeVisible();
    expect(screen.getByText('009890000000001')).toBeVisible();
    expect(screen.getByText('2 مورد یافت شد')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(2);
  });
  it('distinguishes a decimal from a phone prefix and keeps leading decimal points', () => {
    render(<ExtractInfo />);
    const numbers = ['-۰۹۰۰۰۰۰۰۰۰۰٫۵۰', '+.75', '−٫۵۰', '09000000000.25'];
    write('متن ورودی', numbers.join('، '));
    for (const n of numbers) expect(screen.getByText(n, { exact: true })).toBeVisible();
    expect(screen.getByText('4 مورد یافت شد')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(4);
  });

  it('reveals further numeric results in batches and reports the number currently displayed', () => {
    render(<ExtractInfo />);
    write('متن ورودی', Array.from({ length: 24 }, (_, i) => String(i)).join(' '));
    expect(screen.getByText('20 مورد یافت شد')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(20);
    click('نمایش اعداد بیشتر');
    expect(screen.getAllByRole('button', { name: 'کپی' })).toHaveLength(24);
    expect(screen.getByText('24 مورد یافت شد')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'نمایش اعداد بیشتر' })).toBeNull();
  });

  it('reports a denied write and supports retry without a false copied state', async () => {
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<ExtractInfo />);
    write('متن ورودی', '-27.50');
    click('کپی');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('کپی انجام نشد', 'error'));
    expect(toast).not.toHaveBeenCalledWith('کپی شد', 'success');
    click('کپی');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('کپی شد', 'success'));
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith('-27.50');
  });
});

function enter() {
  render(<AddressFaToEnTool compact />);
  write('استان', 'تهران');
  write('شهر', 'تهران');
  write('خیابان', 'ولیعصر');
  write('پلاک', '۱۲');
  expect(field('خروجی تک‌خطی')).toBeVisible();
}

describe('address review and validation', () => {
  it.each([
    ['پلاک', ['-4', '۰', 'x12', '0.5', '۱۲-']],
    ['کدپستی', ['123', '۰۰۰۰۰۰۰۰۰۰', '1234A567890', '۱۲۳۴۵۶۷۸۹۰۱', '12345/67890']],
  ] as const)('rejects invalid %s before producing links, templates or copy', (key, bad) => {
    enter();
    for (const value of bad) {
      write(key, value);
      fireEvent.blur(field(key));
      expect(field(key)).toHaveAttribute('aria-invalid', 'true');
      expect(field(key)).toHaveAccessibleDescription(/[آ-ی]/);
      expect(screen.queryByLabelText('خروجی تک‌خطی')).toBeNull();
      expect(
        screen.queryByRole('button', { name: /کپی تک‌خطی|کپی چندخطی|کپی کل خروجی/ }),
      ).toBeNull();
      expect(screen.queryByRole('link', { name: 'باز کردن در نشان' })).toBeNull();
    }
    write('پلاک', '٠٨');
    write('کدپستی', '۰۱۲۳۴-۵۶۷۸۹');
    expect(field('خروجی تک‌خطی').value).toContain('0123456789');
    write('کدپستی', '');
    expect(field('خروجی تک‌خطی')).toBeVisible();
  });
  it('validates manual postal corrections using the same rules and copies both current outputs', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    enter();
    write('کدپستی', '۱۲۳۴۵۶۷۸۹۰');
    const original = field('خروجی تک‌خطی').value;
    const box = screen.getByText('کدپستی', { selector: 'span', exact: true }).parentElement
      ?.parentElement;
    if (!box) throw Error('No correction card');
    fireEvent.click(within(box).getByRole('button', { name: 'اصلاح املا' }));
    const label = 'اصلاح املای کدپستی';
    write(label, '123x');
    click('ذخیره');
    expect(field(label)).toHaveAttribute('aria-invalid', 'true');
    expect(field('خروجی تک‌خطی').value).toBe(original);
    write(label, '۲۳۴۵۶-۷۸۹۰۱');
    fireEvent.keyDown(field(label), { key: 'Enter' });
    expect(field('خروجی تک‌خطی').value).toContain('2345678901');
    click('کپی تک‌خطی');
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(field('خروجی تک‌خطی').value));
    click('کپی چندخطی');
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('2345678901')),
    );
    write('پلاک', '47');
    expect(field('خروجی تک‌خطی').value).toContain('1234567890');
    expect(field('خروجی تک‌خطی').value).not.toContain('2345678901');
  });
  it('warns about ambiguous and duplicate fragments and invalidates a preview on edit', () => {
    const accept = vi.fn();
    render(<AddressFastInput onParsed={accept} />);
    const text =
      'استان تهران، شهر تهران، محله ونک، خیابان ولیعصر، پلاک ۱۲، واحد ۳، طبقه ۴، کدپستی ۱۲۳۴۵۶۷۸۹۰';
    write('آدرس فارسی', text);
    click('استخراج فیلدها');
    const confirm = 'استفاده از فیلدهای استخراج‌شده';
    expect(screen.getByRole('button', { name: confirm })).toBeVisible();
    write('آدرس فارسی', `${text.replace('پلاک ۱۲', 'پلاک ۳۴')}، بخش نمونه، شهر دوم`);
    expect(screen.queryByRole('button', { name: confirm })).toBeNull();
    click('استخراج فیلدها');
    expect(screen.getByRole('alert')).toHaveTextContent('بخش نمونه');
    expect(screen.getByRole('alert')).toHaveTextContent('شهر دوم');
    click(confirm);
    expect(accept).toHaveBeenCalledWith(
      expect.objectContaining({
        province: 'تهران',
        city: 'تهران',
        district: 'ونک',
        street: 'ولیعصر',
        plaqueNo: '۳۴',
        unit: '۳',
        floor: '۴',
        postalCode: '۱۲۳۴۵۶۷۸۹۰',
      }),
    );
  });
  it('prevents an old parsed address from replacing the form after switching mode', () => {
    const accept = vi.fn();
    render(<AddressFastInput onParsed={accept} />);
    write('آدرس فارسی', 'استان تهران، شهر تهران، خیابان فرعی، پلاک ۱۱');
    click('استخراج فیلدها');
    click('ورود دقیق');
    expect(screen.queryByRole('button', { name: 'استفاده از فیلدهای استخراج‌شده' })).toBeNull();
    click('ورود سریع');
    expect(screen.queryByRole('button', { name: 'استفاده از فیلدهای استخراج‌شده' })).toBeNull();
    expect(field('آدرس فارسی').value).toContain('پلاک ۱۱');
    expect(accept).not.toHaveBeenCalled();
  });

  it('keeps an ambiguous fragment out of missing structured fields and never shortens a long number to a postcode', () => {
    const accept = vi.fn();
    render(<AddressFastInput onParsed={accept} />);
    write('آدرس فارسی', 'شهر: نمونه، کنار خیابان فرعی، 12345678901، پلاک: ۲');
    click('استخراج فیلدها');
    expect(screen.getByRole('alert')).toHaveTextContent('کنار خیابان فرعی');
    expect(screen.getByRole('alert')).toHaveTextContent('12345678901');
    click('استفاده از فیلدهای استخراج‌شده');
    expect(accept).toHaveBeenCalledWith(
      expect.objectContaining({
        province: '',
        city: 'نمونه',
        street: '',
        postalCode: '',
        plaqueNo: '۲',
      }),
    );
  });
});
