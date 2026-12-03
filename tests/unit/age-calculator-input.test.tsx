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
