import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as daysUntil from '@/features/date-tools/days-until';
import PersianCalendar from '@/components/features/date-tools/PersianCalendar';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  expect(document.body).toHaveTextContent('۲ فروردین ۱۴۰۵');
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
  expect(fragment.querySelector('fieldset')).toHaveAttribute('aria-busy', 'true');
  expect(fragment.querySelector('fieldset')).toBeDisabled();
  expect(fragment.querySelector('select')).toBeDisabled();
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
  const jumpYear = screen.getByLabelText('سال تقویم');
  const jumpMonth = screen.getByLabelText('ماه تقویم');
  fireEvent.change(jumpYear, { target: { value: '۱۴۰۲' } });
  fireEvent.change(jumpMonth, { target: { value: '4' } });
  act(() => vi.advanceTimersByTime(500));
  expect(time()).toHaveAttribute('datetime', '2026-03-21');
  expect(time()?.textContent).toContain('شنبه ۱ فروردین ۱۴۰۵');
  expect(month?.textContent).toBe(before);
  vi.setSystemTime(new Date('2026-12-21T20:42:30Z'));
  act(() => window.dispatchEvent(new Event('pageshow')));
  expect(time()?.textContent).toContain('سه‌شنبه ۱ دی ۱۴۰۵');
  expect(time()?.textContent).toContain('۲۲ دسامبر ۲۰۲۶');
  expect(month?.textContent).toBe(before);
  expect(jumpYear).toHaveValue('۱۴۰۲');
  expect(jumpMonth).toHaveValue('4');
  fireEvent.click(screen.getByRole('button', { name: 'نمایش ماه' }));
  expect(screen.getByText('تیر 1402')).toBeVisible();
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('resets invalid jump details when the reader explicitly switches to Tehran or the device', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 20, 12));
  vi.spyOn(daysUntil, 'tehranToday').mockReturnValue('2026-03-21');
  render(<PersianCalendar initialDate="2026-03-21" />);
  const year = screen.getByLabelText('سال تقویم');
  const month = screen.getByLabelText('ماه تقویم');
  for (const [destination, expectedYear, expectedMonth, day] of [
    ['تهران', '1405', '1', '۱'],
    ['دستگاه', '1404', '12', '۲۹'],
  ] as const) {
    fireEvent.change(year, { target: { value: '۰' } });
    fireEvent.change(month, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'نمایش ماه' }));
    expect(screen.getByRole('alert')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: `نمایش امروز ${destination}` }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(year).toHaveValue(expectedYear);
    expect(month).toHaveValue(expectedMonth);
    expect(document.querySelector('[aria-current="date"]')).toHaveTextContent(day);
  }
});

it('links the invalid jump year to its error and focuses it for correction', () => {
  render(<PersianCalendar initialDate="2026-12-27" />);
  const year = screen.getByLabelText('سال تقویم');
  fireEvent.change(year, { target: { value: '۱۴۰۵٫۵' } });
  fireEvent.click(screen.getByRole('button', { name: 'نمایش ماه' }));
  const alert = screen.getByRole('alert');
  expect(year).toHaveAttribute('aria-invalid', 'true');
  expect(year).toHaveAccessibleDescription(alert.textContent ?? '');
  expect(year).toHaveFocus();
  fireEvent.change(year, { target: { value: '١٤٠٤' } });
  expect(year).not.toHaveAttribute('aria-invalid', 'true');
  expect(year).not.toHaveAttribute('aria-describedby');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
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
