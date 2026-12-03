import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CheckPenaltyCalculator from '@/components/features/finance/CheckPenaltyCalculator';

function setInput(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const resultLabel = 'نتیجه محاسبه خسارت';

describe('check penalty calculator numeric inputs', () => {
  it('accepts Persian amounts using the default index selections', () => {
    render(<CheckPenaltyCalculator />);

    setInput('مبلغ اصلی چک', '۵۰۰٬۰۰۰');

    const result = screen.getByRole('region', { name: resultLabel });
    expect(within(result).getByText('۵۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it.each([
    ['500,000', '100.5', '201'],
    ['۵۰۰٬۰۰۰', '۱۰۰٫۵', '۲۰۱'],
    ['٥٠٠٬٠٠٠', '١٠٠٫٥', '٢٠١'],
  ])('treats localized amounts and manual indexes equivalently (%s)', (principal, due, paid) => {
    render(<CheckPenaltyCalculator />);
    fireEvent.click(screen.getByLabelText('ورود دستی شاخص CPI'));
    setInput('مبلغ اصلی چک', principal);
    setInput('شاخص CPI سال سررسید', due);
    setInput('شاخص CPI سال پرداخت', paid);

    const result = screen.getByRole('region', { name: resultLabel });
    expect(within(result).getByText('2.0000')).toBeInTheDocument();
    expect(within(result).getByText('۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it.each(['100x', '1e3', '1,2', 'Infinity'])(
    'clears the prior result on invalid input (%s)',
    (invalid) => {
      render(<CheckPenaltyCalculator />);
      fireEvent.click(screen.getByLabelText('ورود دستی شاخص CPI'));
      setInput('مبلغ اصلی چک', '500');
      setInput('شاخص CPI سال سررسید', '100');
      setInput('شاخص CPI سال پرداخت', '200');
      expect(screen.getByRole('region', { name: resultLabel })).toBeInTheDocument();

      setInput('شاخص CPI سال پرداخت', invalid);

      expect(screen.queryByRole('region', { name: resultLabel })).not.toBeInTheDocument();
      expect(screen.getByLabelText('شاخص CPI سال پرداخت')).toHaveAttribute('aria-invalid', 'true');
    },
  );
});
