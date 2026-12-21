import { renderToStaticMarkup } from 'react-dom/server';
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
  expect(screen.getByText('امروز به وقت تهران', { exact: false })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'امروز' }));
  expect(screen.getByText('فروردین 1405')).toBeTruthy();
  expect(screen.getByText('۲', { exact: true })).toHaveAttribute('aria-current', 'date');
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('exposes a single unambiguous Tehran civil day in HTML before hydration', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-20T20:29:59Z'));
  const result = renderToStaticMarkup(<PersianCalendar initialDate="2026-03-21" />);
  const fragment = document.createElement('div');
  fragment.innerHTML = result;
  const time = fragment.querySelector('time');
  expect(time).toHaveAttribute('datetime', '2026-03-21');
  expect(time?.textContent).toContain('شنبه ۱ فروردین ۱۴۰۵');
  expect(time?.textContent).toContain('۲۱ مارس ۲۰۲۶');
  expect(fragment.querySelectorAll('[aria-current="date"]')).toHaveLength(1);
  expect(fragment.textContent).not.toContain('تاریخ دستگاه');
});

it('changes the answer at Tehran midnight and preserves a month the reader selected', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-20T20:29:59.500Z'));
  const { container, unmount } = render(<PersianCalendar initialDate="2026-03-20" />);
  const time = () => container.querySelector('time');
  expect(time()?.textContent).toContain('جمعه ۲۹ اسفند ۱۴۰۴');
  fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
  const month = screen.getByRole('button', { name: 'ماه قبل' }).nextElementSibling;
  const before = month?.textContent;
  act(() => vi.advanceTimersByTime(500));
  expect(time()).toHaveAttribute('datetime', '2026-03-21');
  expect(time()?.textContent).toContain('شنبه ۱ فروردین ۱۴۰۵');
  expect(month?.textContent).toBe(before);
  vi.setSystemTime(new Date('2026-12-21T20:42:30Z'));
  act(() => window.dispatchEvent(new Event('pageshow')));
  expect(time()?.textContent).toContain('سه‌شنبه ۱ دی ۱۴۰۵');
  expect(time()?.textContent).toContain('۲۲ دسامبر ۲۰۲۶');
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
