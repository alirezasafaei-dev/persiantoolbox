import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AgeCalculator from '@/components/features/date-tools/AgeCalculator';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fillBirthDate(year: string, month: string, day: string) {
  fireEvent.change(screen.getByLabelText('سال تولد'), { target: { value: year } });
  fireEvent.change(screen.getByLabelText('ماه تولد'), { target: { value: month } });
  fireEvent.change(screen.getByLabelText('روز تولد'), { target: { value: day } });
}

it('calculates the same age with Persian, Arabic, and ASCII date parts', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 3, 12));
  render(<AgeCalculator />);

  fillBirthDate('۱۳۷۵', '۶', '۱۵');
  const summary = screen.getByText(/^\d+ سال و \d+ ماه و \d+ روز$/).textContent;
  expect(summary).toBeTruthy();
  fillBirthDate('١٣٧٥', '٦', '١٥');
  expect(screen.getByText(summary ?? '')).toBeInTheDocument();
  fillBirthDate('1375', '6', '15');
  expect(screen.getByText(summary ?? '')).toBeInTheDocument();
});

it('rejects exponent, fractional, and invalid Gregorian dates', () => {
  render(<AgeCalculator />);
  fireEvent.click(screen.getByRole('button', { name: 'تولد میلادی' }));
  fillBirthDate('1996', '1e1', '1');
  expect(screen.queryByText('سن دقیق شما')).not.toBeInTheDocument();
  fillBirthDate('1996', '2', '1.5');
  expect(screen.queryByText('سن دقیق شما')).not.toBeInTheDocument();
  fillBirthDate('1996', '2', '30');
  expect(screen.queryByText('سن دقیق شما')).not.toBeInTheDocument();
  fillBirthDate('١٩٩٦', '۲', '۲۹');
  expect(screen.getByText('سن دقیق شما')).toBeInTheDocument();
});

it('counts whole calendar months before remaining days across short months', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 1, 12));
  render(<AgeCalculator />);
  fireEvent.click(screen.getByRole('button', { name: 'تولد میلادی' }));
  fillBirthDate('2000', '1', '31');
  expect(screen.getByText('26 سال و 1 ماه و 1 روز')).toBeInTheDocument();
  expect(screen.getByText((9526).toLocaleString('fa'))).toBeInTheDocument();
});

it('treats the last day of a short month as the monthly or yearly anniversary', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2025, 1, 28, 12));
  render(<AgeCalculator />);
  fireEvent.click(screen.getByRole('button', { name: 'تولد میلادی' }));
  fillBirthDate('2025', '1', '31');
  expect(screen.getByText('0 سال و 1 ماه و 0 روز')).toBeInTheDocument();
  fillBirthDate('2024', '2', '29');
  expect(screen.getByText('1 سال و 0 ماه و 0 روز')).toBeInTheDocument();
});

it('explains invalid, future, and unsupported birth dates without retaining a result', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 26, 12));
  render(<AgeCalculator />);
  fillBirthDate('978', '1', '1');
  expect(screen.getByText('427 سال و 9 ماه و 5 روز')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'تولد میلادی' }));
  fillBirthDate('2025', '2', '29');
  expect(screen.getByRole('alert')).toHaveTextContent('تاریخ تولد معتبر نیست');
  expect(screen.queryByText('سن دقیق شما')).not.toBeInTheDocument();
  fillBirthDate('2026', '12', '27');
  expect(screen.getByRole('alert')).toHaveTextContent('تاریخ تولد نمی‌تواند در آینده باشد');
  fillBirthDate('1', '1', '1');
  expect(screen.getByRole('alert')).toHaveTextContent('بازهٔ پشتیبانی‌شده');
  fillBirthDate('2026', '12', '26');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('0 سال و 0 ماه و 0 روز')).toBeInTheDocument();
});
