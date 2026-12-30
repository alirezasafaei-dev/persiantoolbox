import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoanPage from '@/components/features/loan/LoanPage';
import { formatMoneyFa } from '@/shared/utils/numbers';

const { save, toast } = vi.hoisted(() => ({ save: vi.fn(), toast: vi.fn() }));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: toast }) }));
vi.mock('@/shared/analytics/financeSaved', () => ({ saveFinanceCalculation: save }));
vi.mock('@/components/features/finance/SavedFinanceCalculations', () => ({ default: () => null }));
vi.mock('@/components/ui/ShareResult', () => ({ default: () => null }));

const copy = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => {
  copy.mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function fill(name: RegExp, value: string) {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

function setInstallment(rate: string) {
  fill(/مبلغ وام/, '۱۲,۰۰۰,۰۰۰');
  fill(/نرخ سود سالانه/, rate);
  fill(/مدت بازپرداخت/, '۱۲');
}

describe('loan calculator workflows', () => {
  it('copies and saves the displayed zero-interest schedule and revokes the CSV link', async () => {
    const create = vi.fn(() => 'blob:loan-result');
    const revoke = vi.fn();
    class DownloadURL extends URL {
      static override createObjectURL = create;
      static override revokeObjectURL = revoke;
    }
    vi.stubGlobal('URL', DownloadURL);
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<LoanPage />);
    setInstallment('۰');
    click('محاسبه کن');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const monthly = `${formatMoneyFa(1_000_000)} تومان`;
    expect(screen.getByText(monthly)).toBeVisible();
    click('ذخیره محاسبه');
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ tool: 'loan', summary: expect.stringContaining(monthly) }),
    );
    for (const label of ['قسط ماهانه', 'مبلغ کل', 'سود کل', 'نرخ موثر سالانه']) {
      click(`کپی ${label}`);
    }
    expect(copy.mock.calls.map(([text]) => text)).toEqual([
      monthly,
      `${formatMoneyFa(12_000_000)} تومان`,
      `${formatMoneyFa(0)} تومان`,
      '0.00%',
    ]);
    await waitFor(() => expect(toast).toHaveBeenCalledWith('قسط ماهانه کپی شد', 'success'));
    click(/دانلود نتیجه/);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'text/csv;charset=utf-8' }),
    );
    expect(download).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith('blob:loan-result');
  });

  it('requires complete stepped terms, renders both periods, and reports clipboard denial', async () => {
    render(<LoanPage />);
    click(/^اقساط پلکانی/);
    setInstallment('۱۲');
    click('محاسبه کن');
    expect(screen.getByRole('alert')).toHaveTextContent('تعداد ماه');
    click(/تنظیمات بیشتر/);
    expect(screen.queryByRole('textbox', { name: /تعداد ماه هر مرحله/ })).toBeNull();
    click(/تنظیمات بیشتر/);
    fill(/تعداد ماه هر مرحله/, '۶');
    fill(/افزایش نرخ هر مرحله/, '۲');
    click('محاسبه سریع');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('جزئیات اقساط پلکانی')).toBeVisible();
    expect(screen.getAllByRole('row')).toHaveLength(3);
    copy.mockRejectedValueOnce(new Error('denied'));
    click('کپی قسط ماهانه');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('کپی انجام نشد', 'error'));
  });

  it.each([
    [
      /^محاسبه نرخ سود/,
      [
        [/مبلغ وام/, '12000000'],
        [/قسط ماهانه/, '1100000'],
        [/مدت بازپرداخت/, '12'],
      ],
      13_200_000,
    ],
    [
      /^محاسبه مبلغ وام/,
      [
        [/قسط ماهانه/, '1000000'],
        [/نرخ سود سالانه/, '0'],
        [/مدت بازپرداخت/, '12'],
      ],
      12_000_000,
    ],
    [
      /^محاسبه مدت بازپرداخت/,
      [
        [/مبلغ وام/, '12000000'],
        [/نرخ سود سالانه/, '0'],
        [/قسط ماهانه/, '1000000'],
      ],
      12_000_000,
    ],
  ] as const)(
    'calculates the selected inverse mode %s from its own required fields',
    async (mode, fields, total) => {
      render(<LoanPage />);
      click(mode);
      expect(screen.getByRole('button', { name: mode })).toHaveAttribute('aria-pressed', 'true');
      for (const [name, value] of fields) fill(name, value);
      click('محاسبه کن');
      expect(screen.queryByRole('alert')).toBeNull();
      click('کپی مبلغ کل');
      await waitFor(() => expect(copy).toHaveBeenCalledWith(`${formatMoneyFa(total)} تومان`));
    },
  );

  it('replaces a prior result with an error after clearing a required loan amount', () => {
    render(<LoanPage />);
    click(/^قرض‌الحسنه/);
    setInstallment('۴');
    click('محاسبه کن');
    expect(screen.getByRole('button', { name: 'ذخیره محاسبه' })).toBeVisible();
    fill(/مبلغ وام/, '');
    click('محاسبه کن');
    expect(screen.getByRole('alert')).toHaveTextContent('مبلغ وام');
    expect(screen.queryByRole('button', { name: 'ذخیره محاسبه' })).toBeNull();
  });

  it('immediately invalidates the displayed result and save action on editing a field', () => {
    render(<LoanPage />);
    setInstallment('۹');
    click('محاسبه کن');
    expect(screen.getByRole('button', { name: 'ذخیره محاسبه' })).toBeVisible();
    fill(/مبلغ وام/, '۲۴۰۰۰۰۰۰');
    expect(screen.queryByRole('button', { name: 'ذخیره محاسبه' })).toBeNull();
    expect(screen.queryByRole('button', { name: /دانلود نتیجه/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'کپی قسط ماهانه' })).toBeNull();
    click('محاسبه کن');
    expect(screen.getByRole('button', { name: 'ذخیره محاسبه' })).toBeVisible();
  });
});
