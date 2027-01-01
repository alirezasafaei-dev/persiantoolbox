import { afterEach, it, expect } from 'vitest';
import { cleanup, render, fireEvent, screen } from '@testing-library/react';
import LivingCost from '@/components/features/finance/LivingCost';
import { formatMoneyFa } from '@/shared/utils';

afterEach(cleanup);
function set(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
it('uses only entered costs and excludes conflicting rents and deselected categories', () => {
  render(<LivingCost />);
  expect(screen.queryByText('هزینه ماهانه')).toBeNull();
  set(/اجاره آپارتمان ۱/, '5000000');
  expect(screen.getByText(formatMoneyFa(5000000))).toBeTruthy();
  set(/اجاره آپارتمان ۲/, '7000000');
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('هزینه ماهانه')).toBeNull();
  set(/اجاره آپارتمان ۲/, '');
  fireEvent.click(screen.getByRole('button', { name: /مسکن/ }));
  expect(screen.queryByText('هزینه ماهانه')).toBeNull();
});
it('requires a quantity for unit costs and counts an annual fee once', () => {
  render(<LivingCost />);
  set(/^غذای رستوران/, '200000');
  expect(screen.getByRole('alert')).toBeTruthy();
  set(/^تعداد ماهانه.*غذای رستوران/, '3');
  expect(screen.getByText(formatMoneyFa(600000))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /آموزش/ }));
  set(/مدرسه دولتی/, '1200000');
  expect(screen.getByText(formatMoneyFa(700000))).toBeTruthy();
  expect(screen.getByText(formatMoneyFa(8400000))).toBeTruthy();
  set(/مدرسه دولتی/, '-1');
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('هزینه سالانه')).toBeNull();
});
