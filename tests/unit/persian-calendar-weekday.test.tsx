import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
