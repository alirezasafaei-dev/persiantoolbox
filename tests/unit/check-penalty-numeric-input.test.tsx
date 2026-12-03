import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CheckPenaltyCalculator from '@/components/features/finance/CheckPenaltyCalculator';

function setInput(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const resultLabel = 'نتیجه محاسبه خسارت';

describe('check penalty calculator numeric inputs', () => {
  it('requires explicit indexes and shows a result only after both are entered', () => {
    render(<CheckPenaltyCalculator />);

    setInput('مبلغ اصلی چک', '۵۰۰٬۰۰۰');
    expect(screen.queryByRole('region', { name: resultLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    setInput('شاخص ماه سررسید چک', '۱۰۰');
    expect(screen.queryByRole('region', { name: resultLabel })).not.toBeInTheDocument();
    setInput('شاخص ماه پرداخت چک', '۲۰۰');

    const result = screen.getByRole('region', { name: resultLabel });
    expect(within(result).getByText('۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it.each([
    ['500,000', '100.5', '201'],
    ['۵۰۰٬۰۰۰', '۱۰۰٫۵', '۲۰۱'],
    ['٥٠٠٬٠٠٠', '١٠٠٫٥', '٢٠١'],
  ])('treats localized amounts and manual indexes equivalently (%s)', (principal, due, paid) => {
    render(<CheckPenaltyCalculator />);
    setInput('مبلغ اصلی چک', principal);
    setInput('شاخص ماه سررسید چک', due);
    setInput('شاخص ماه پرداخت چک', paid);

    const result = screen.getByRole('region', { name: resultLabel });
    expect(within(result).getByText('2.0000')).toBeInTheDocument();
    expect(within(result).getByText('۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it.each(['100x', '1e3', '1,2', 'Infinity'])(
    'clears the prior result on invalid input (%s)',
    (invalid) => {
      render(<CheckPenaltyCalculator />);
      setInput('مبلغ اصلی چک', '500');
      setInput('شاخص ماه سررسید چک', '100');
      setInput('شاخص ماه پرداخت چک', '200');
      expect(screen.getByRole('region', { name: resultLabel })).toBeInTheDocument();

      setInput('شاخص ماه پرداخت چک', invalid);

      expect(screen.queryByRole('region', { name: resultLabel })).not.toBeInTheDocument();
      expect(screen.getByLabelText('شاخص ماه پرداخت چک')).toHaveAttribute('aria-invalid', 'true');
    },
  );
});
