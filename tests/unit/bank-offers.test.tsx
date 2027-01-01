import { afterEach, it, expect } from 'vitest';
import { cleanup, render, fireEvent, screen } from '@testing-library/react';
import Bank from '@/components/features/finance/BankRateComparator';
import { formatMoneyFa } from '@/shared/utils';

afterEach(cleanup);
const set = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
it('compares only supplied offers and retains them separately per term', () => {
  render(<Bank />);
  expect(screen.queryByText('بهترین')).toBeNull();
  expect(screen.queryAllByText(/سود سالانه:/)).toHaveLength(0);
  set('مبلغ سپرده', '۱۲٬۰۰۰٬۰۰۰');
  set('نرخ سالانه بانک ملی', '۲۳');
  set('نرخ سالانه بانک ملت', '23');
  expect(screen.getAllByText(/سود سالانه:/)).toHaveLength(2);
  expect(screen.getAllByText(new RegExp(formatMoneyFa(230000)))).toHaveLength(2);
  expect(screen.getAllByText(/بالاترین نرخ مشترک/)).toHaveLength(2);
  fireEvent.click(screen.getByText('کوتاه‌مدت'));
  expect(screen.queryAllByText(/سود سالانه:/)).toHaveLength(0);
  set('نرخ سالانه بانک ملی', '0');
  expect(screen.getByText(/سود سالانه:/)).toBeTruthy();
  fireEvent.click(screen.getByText('بلندمدت'));
  expect(screen.getAllByText(/سود سالانه:/)).toHaveLength(2);
});
it('withholds invalid results and recovers', () => {
  render(<Bank />);
  set('نرخ سالانه بانک ملی', '-1');
  expect(screen.getByRole('alert')).toBeTruthy();
  set('نرخ سالانه بانک ملی', '10.5');
  set('مبلغ سپرده', '1,2');
  expect(screen.queryByText(/سود سالانه:/)).toBeNull();
  set('مبلغ سپرده', '12,000,000');
  expect(screen.getByText(/سود سالانه:/).textContent).toContain(formatMoneyFa(1260000));
});
