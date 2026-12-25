import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WeekdayFinder from '@/components/features/date-tools/WeekdayFinder';

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function setDate(year: string, month: string, day: string) {
  fill('سال', year);
  fill('ماه', month);
  fill('روز', day);
}

describe('weekday finder date input', () => {
  it('accepts mixed Persian and Arabic digits in the Jalali date and a negative offset', () => {
    render(<WeekdayFinder />);
    setDate('۱۴۰۳', '١', '۱');
    expect(screen.getByText('چهارشنبه', { exact: true })).toBeInTheDocument();

    fill('جابجایی روز', '−۱');
    expect(screen.getByText('سه‌شنبه', { exact: true })).toBeInTheDocument();
  });

  it('recalculates Gregorian leap-day input and clears a stale result after malformed input', () => {
    render(<WeekdayFinder />);
    fireEvent.click(screen.getByRole('button', { name: 'تاریخ میلادی' }));
    setDate('۲۰۲۴', '۲', '۲۹');
    expect(screen.getByText('پنجشنبه', { exact: true })).toBeInTheDocument();

    fill('سال', '2024.5');
    expect(screen.queryByText('پنجشنبه', { exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it.each(['1e3', '0x10', '۱٫۵', '9999999999999999'])(
    'rejects malformed or unsafe offsets (%s)',
    (invalid) => {
      render(<WeekdayFinder />);
      setDate('1403', '1', '1');
      expect(screen.getByText('چهارشنبه', { exact: true })).toBeInTheDocument();

      fill('جابجایی روز', invalid);
      expect(screen.queryByRole('heading', { name: 'نتیجه' })).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toBeInTheDocument();
    },
  );
});

it('provides a signed offset control usable with a numeric mobile keyboard', () => {
  render(<WeekdayFinder />);
  setDate('1403', '1', '1');
  const offset = screen.getByLabelText('جابجایی روز');
  expect(offset).toHaveAttribute('inputmode', 'numeric');
  fill('جابجایی روز', '۱');
  expect(screen.getByText('پنجشنبه', { exact: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'تغییر علامت جابه‌جایی' }));
  expect(offset).toHaveValue('-1');
  expect(screen.getByText('سه‌شنبه', { exact: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'تغییر علامت جابه‌جایی' }));
  expect(offset).toHaveValue('1');
});
