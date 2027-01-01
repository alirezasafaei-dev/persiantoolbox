import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, fireEvent, screen } from '@testing-library/react';
import Loan from '@/components/features/finance/LoanVsInvestmentCalculator';
import Rent from '@/components/features/finance/RentVsBuyCalculator';
import { formatMoneyFa } from '@/shared/utils';

afterEach(cleanup);
const result = () => screen.queryByRole('region', { name: 'نتایج محاسبه' });
const calculate = () => fireEvent.click(screen.getByText('مقایسه کن'));
function set(index: number, value: string) {
  const input = screen.getAllByRole('spinbutton')[index];
  if (!input) {
    throw new Error(`Missing input at index ${index}`);
  }
  fireEvent.change(input, { target: { value } });
}
function fill(values: number[]) {
  values.forEach((n, i) => set(i, String(n)));
  calculate();
}
describe('loan comparisons', () => {
  it('amortizes at zero and clears old results on edit', () => {
    render(<Loan />);
    fill([12000000, 0, 2, 0, 2]);
    expect(screen.getByText(/مانده وام:.*۶/).textContent).toContain(formatMoneyFa(6000000));
    expect(screen.getAllByText(/مانده وام:/)[1]?.textContent?.trim()).toBe(
      `مانده وام: ${formatMoneyFa(0)}`,
    );
    expect(result()?.textContent).toContain('سربه‌سر');
    set(1, '12');
    expect(result()).toBeNull();
  });
  it('compounds monthly and shows the signed difference', () => {
    render(<Loan />);
    fill([12000000, 12, 1, 10, 2]);
    for (const n of [794226, 2644692, 1850466])
      expect(result()?.textContent).toContain(formatMoneyFa(n));
    set(3, '0');
    calculate();
    expect(result()?.textContent).toContain(formatMoneyFa(-794226));
  });
  it('rejects incomplete or fractional terms', () => {
    render(<Loan />);
    for (const v of ['', '1.5', '0', '31']) {
      set(2, v);
      calculate();
      expect(result()).toBeNull();
      expect(screen.getByRole('alert')).toBeTruthy();
    }
  });
  it('distinguishes cash paid from property value and rejects excess down payment', () => {
    render(<Rent />);
    fill([100000000, 20000000, 0, 1, 1000000, 0, 1]);
    expect(result()?.textContent).toContain(formatMoneyFa(6666667));
    expect(document.body.textContent).not.toContain(formatMoneyFa(105000000));
    set(1, '120000000');
    expect(result()).toBeNull();
    calculate();
    expect(result()).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
    set(1, '100000000');
    calculate();
    expect(result()?.textContent).toContain(formatMoneyFa(100000000));
  });
});
