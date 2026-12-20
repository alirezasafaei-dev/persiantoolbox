import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DaysUntil from '@/components/features/date-tools/DaysUntil';
import { trackAnalyticsEvent } from '@/shared/analytics/events';
import type * as Analytics from '@/shared/analytics/events';
import { ToastContext } from '@/shared/ui/toast-context';

vi.mock('@/shared/analytics/events', async (importOriginal) => ({
  ...(await importOriginal<typeof Analytics>()),
  trackAnalyticsEvent: vi.fn(),
}));

const toast = vi.fn();
function setup(date = '2026-03-21') {
  render(
    <ToastContext.Provider value={{ showToast: toast }}>
      <DaysUntil initialDate={date} />
    </ToastContext.Provider>,
  );
}

function calculate(text: string) {
  fireEvent.change(screen.getByLabelText('تاریخ مقصد'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'محاسبه' }));
}

describe('Persian countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-21T12:00:00Z'));
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('updates both year boundaries and the selected date at Tehran midnight without a new submission', () => {
    vi.setSystemTime(new Date('2026-03-20T20:29:59Z'));
    setup('2026-03-20');
    const year = screen.getByRole('region', { name: 'پایان سال و آغاز سال بعد' });
    expect(within(year).getByText('امروز')).toBeInTheDocument();
    expect(within(year).getByText('۱ روز')).toBeInTheDocument();
    expect(trackAnalyticsEvent).not.toHaveBeenCalled();
    calculate('۱۴۰۵/۱/۱');
    expect(screen.getByRole('status')).toHaveTextContent('۱ روز مانده');
    act(() => vi.advanceTimersByTime(1100));
    expect(screen.getByRole('status')).toHaveTextContent('تاریخ مقصد امروز است');
    expect(within(year).getByText('۳۶۴ روز')).toBeInTheDocument();
    expect(within(year).getByText('۳۶۵ روز')).toBeInTheDocument();
    expect(trackAnalyticsEvent).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid input and clears stale results and errors when editing or switching calendar', () => {
    setup();
    calculate('۱۴۰۴/۱۲/۳۰');
    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ شمسی');
    expect(screen.getByLabelText('تاریخ مقصد')).toHaveAttribute('aria-invalid', 'true');
    expect(vi.mocked(trackAnalyticsEvent).mock.calls.map(([event]) => event)).toEqual([
      'tool_start',
    ]);
    calculate('۱۴۰۵۰۱۱۱');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('۱۰ روز مانده');
    expect(screen.getByRole('status')).toHaveTextContent('۱ هفته و ۳ روز');
    fireEvent.change(screen.getByLabelText('تاریخ مقصد'), { target: { value: '۱۴۰۵۰۱' } });
    expect(screen.queryByText(/۱۰ روز مانده/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'میلادی' }));
    expect(screen.getByLabelText('تاریخ مقصد')).toHaveValue('');
    calculate('2026-03-20');
    expect(screen.getByRole('status')).toHaveTextContent('۱ روز گذشته');
    expect(vi.mocked(trackAnalyticsEvent).mock.calls).toEqual([
      ['tool_start', { tool_id: 'days-until', category: 'date-tools' }],
      ['tool_complete', { tool_id: 'days-until', category: 'date-tools' }],
    ]);
  });

  it('recomputes after resuming from the background and copies only on request', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    setup();
    calculate('١٤٠٥-۰۱-03');
    expect(writeText).not.toHaveBeenCalled();
    vi.setSystemTime(new Date('2026-03-22T13:00:00Z'));
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.getByRole('status')).toHaveTextContent('۱ روز مانده');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'کپی نتیجه' }));
    });
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('۱۴۰۵/۰۱/۰۳'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('۱۴۰۵/۰۱/۰۲'));
    expect(toast).toHaveBeenCalledWith('کپی شد');
    writeText.mockRejectedValueOnce(new Error('blocked'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'کپی نتیجه' }));
    });
    expect(toast).toHaveBeenLastCalledWith(expect.any(String), 'error');
    expect(screen.getByRole('status')).toHaveTextContent('۱ روز مانده');
  });
});
