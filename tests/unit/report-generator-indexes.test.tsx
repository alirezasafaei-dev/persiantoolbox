import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ReportGenerator from '@/components/features/finance/ReportGenerator';

function setInput(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}

describe('financial PDF report inputs', () => {
  it.each([
    {
      type: 'check_penalty',
      amount: 'مبلغ اصلی چک',
      first: 'شاخص ماه سررسید چک',
      second: 'شاخص ماه پرداخت چک',
      preview: 'پیش‌نمایش گزارش',
    },
    {
      type: 'mahr',
      amount: 'مبلغ مهریه به وجه رایج',
      first: 'شاخص سال وقوع عقد',
      second: 'شاخص سال قبل از پرداخت',
      preview: 'پیش‌نمایش گزارش مهریه',
    },
  ])('requires explicit indexes before preview and export for $type', (fields) => {
    render(<ReportGenerator />);
    setInput('نوع گزارش', fields.type);
    const download = screen.getByRole('button', { name: 'دانلود گزارش PDF' });

    setInput(fields.amount, '500,000');
    expect(download).toBeDisabled();
    expect(screen.queryByRole('region', { name: fields.preview })).toBeNull();
    expect(screen.getAllByRole('combobox')).toHaveLength(1);

    setInput(fields.amount, '۵۰۰٬۰۰۰');
    setInput(fields.first, '۱۰۰٫۵');
    expect(download).toBeDisabled();
    setInput(fields.second, '٢٠١');

    const preview = screen.getByRole('region', { name: fields.preview });
    expect(within(preview).getByText('۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(download).toBeEnabled();

    setInput(fields.second, '201x');
    expect(download).toBeDisabled();
    expect(screen.queryByRole('region', { name: fields.preview })).toBeNull();
    expect(screen.getByLabelText(fields.second)).toHaveAttribute('aria-invalid', 'true');
  });

  it('still calculates a debt adjustment from the entered rate', () => {
    render(<ReportGenerator />);
    setInput('نوع گزارش', 'debt_adjustment');
    setInput('مبلغ اصلی بدهی', '1000');
    setInput('نرخ تعدیل', '20');
    const preview = screen.getByRole('region', { name: 'پیش‌نمایش گزارش تعدیل بدهی' });
    expect(within(preview).getByText('۱٬۲۰۰ تومان')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'دانلود گزارش PDF' })).toBeEnabled();
  });

  it('shows an export error and allows retry if the PDF font is unavailable', async () => {
    const fetchFont = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 404 }));
    try {
      render(<ReportGenerator />);
      setInput('مبلغ اصلی چک', '1000');
      setInput('شاخص ماه سررسید چک', '100');
      setInput('شاخص ماه پرداخت چک', '120');
      const download = screen.getByRole('button', { name: 'دانلود گزارش PDF' });
      fireEvent.click(download);

      expect(await screen.findByRole('alert')).toHaveTextContent('ساخت گزارش PDF انجام نشد');
      expect(download).toBeEnabled();
    } finally {
      fetchFont.mockRestore();
    }
  });
});
