import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import PersianCalendar from '@/components/features/date-tools/PersianCalendar';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('aligns the first day of Aban and Azar 1405 with the correct weekday headers', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
  render(<PersianCalendar initialDate="2026-12-03" />);

  const firstDayHeader = () => {
    const firstDay = screen.getByText('۱', { exact: true });
    const cells = Array.from(firstDay.parentElement?.children ?? []);
    return cells[(cells.indexOf(firstDay) - 7) % 7]?.textContent;
  };

  expect(firstDayHeader()).toBe('یکشنبه');
  fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
  expect(firstDayHeader()).toBe('جمعه');
  fireEvent.click(screen.getByRole('button', { name: 'امروز' }));
  expect(firstDayHeader()).toBe('یکشنبه');
});

it('rolls over at local midnight without losing the selected month', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 20, 23, 59, 59));
  const { unmount } = render(<PersianCalendar initialDate="2026-03-20" />);
  expect(screen.getByText('اسفند 1404')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('فروردین 1405')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
  act(() => vi.advanceTimersByTime(86400000));
  expect(screen.getByText('اسفند 1404')).toBeTruthy();
  expect(screen.getByText('امروز: 2 فروردین 1405')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'امروز' }));
  expect(screen.getByText('فروردین 1405')).toBeTruthy();
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('jumps directly to a selected Persian month and year, validates the range and prevents boundary overflow', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 26, 12));
  render(<PersianCalendar initialDate="2026-12-26" />);
  const year = screen.getByLabelText('سال تقویم');
  const month = screen.getByLabelText('ماه تقویم');
  const apply = screen.getByRole('button', { name: 'نمایش ماه' });
  fireEvent.change(year, { target: { value: '۱۴۰۳' } });
  fireEvent.change(month, { target: { value: '12' } });
  fireEvent.click(apply);
  expect(screen.getByText('اسفند 1403')).toBeInTheDocument();
  expect(screen.getByText('۳۰', { exact: true })).toBeInTheDocument();
  fireEvent.change(year, { target: { value: '۳۱۷۸' } });
  fireEvent.click(apply);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(screen.getByText('اسفند 1403')).toBeInTheDocument();
  fireEvent.change(year, { target: { value: '۱' } });
  fireEvent.change(month, { target: { value: '1' } });
  fireEvent.click(apply);
  expect(screen.getByRole('button', { name: 'ماه قبل' })).toBeDisabled();
  fireEvent.change(year, { target: { value: '۳۱۷۷' } });
  fireEvent.change(month, { target: { value: '12' } });
  fireEvent.click(apply);
  expect(screen.getByRole('button', { name: 'ماه بعد' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'امروز' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('دی 1405')).toBeInTheDocument();
});
