import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DateConverterPage from '@/components/features/date-tools/DateConverter';

const { showToast, start, complete } = vi.hoisted(() => ({
  showToast: vi.fn(),
  start: vi.fn(),
  complete: vi.fn(),
}));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast }) }));
vi.mock('@/shared/analytics/useToolFunnel', () => ({
  useToolFunnel: () => ({ start, complete }),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function enterDate(calendar: 'شمسی' | 'میلادی', year: string, month: string, day: string) {
  for (const [part, value] of [
    ['سال', year],
    ['ماه', month],
    ['روز', day],
  ]) {
    fireEvent.change(screen.getByLabelText(`${part} ${calendar}`), { target: { value } });
  }
}

describe('date converter input', () => {
  it('does not convert a fractional Jalali date to an unintended day', () => {
    render(<DateConverterPage />);
    enterDate('شمسی', '1405', '1', '1');
    expect(screen.getByText('2026-03-21')).toBeVisible();

    fireEvent.change(screen.getByLabelText('روز شمسی'), { target: { value: '1.5' } });
    expect(screen.queryByText('2026-03-21')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
  });

  it('accepts Persian and Arabic digits for both calendar directions', () => {
    render(<DateConverterPage />);
    enterDate('شمسی', '۱۴۰۵', '۰۱', '۰۱');
    expect(screen.getByText('2026-03-21')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'میلادی به شمسی' }));
    enterDate('میلادی', '٢٠٢٦', '٠٣', '٢١');
    expect(screen.getByText('1405/01/01')).toBeVisible();

    fireEvent.change(screen.getByLabelText('سال میلادی'), { target: { value: '2e3' } });
    expect(screen.queryByText('1405/01/01')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
  });
});

describe('date converter shortcuts and results', () => {
  it('accepts eight digits from a phone keyboard and keeps fields editable', () => {
    render(<DateConverterPage />);
    const year = screen.getByLabelText('سال شمسی');
    expect(start).not.toHaveBeenCalled();
    fireEvent.change(year, { target: { value: '۱۴۰۳۱۲۳۰' } });
    expect(screen.getByText('2025-03-20')).toBeVisible();
    expect(start).toHaveBeenCalledWith();
    expect(complete).toHaveBeenCalledWith();
    fireEvent.change(screen.getByLabelText('روز شمسی'), { target: { value: '۲۹' } });
    expect(screen.getByText('2025-03-19')).toBeVisible();
    expect(screen.queryByText('2025-03-20')).not.toBeInTheDocument();
  });

  it('splits a pasted date without changing direction or replacing the other draft', () => {
    render(<DateConverterPage />);
    enterDate('شمسی', '۱۴۰۵', '۱', '۱');
    fireEvent.click(screen.getByRole('button', { name: 'میلادی به شمسی' }));
    fireEvent.paste(screen.getByLabelText('ماه میلادی'), {
      clipboardData: { getData: () => ' ٢٠٢٤-3-٢٠ ' },
    });
    expect(screen.getByText('1403/01/01')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'شمسی به میلادی' }));
    expect(screen.getByText('2026-03-21')).toBeVisible();
  });

  it('clears stale results for invalid compact dates and does not guess malformed dates', () => {
    render(<DateConverterPage />);
    const year = screen.getByLabelText('سال شمسی');
    fireEvent.change(year, { target: { value: '۱۴۰۴۱۲۳۰' } });
    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
    expect(complete).not.toHaveBeenCalled();
    fireEvent.change(year, { target: { value: '۱۴۰۳/۰۱/۰۱' } });
    expect(screen.getByText('2024-03-20')).toBeVisible();
    for (const value of ['۱۴۰۵/۰۱-۰۱', '1403010', '2024-03-20T00:00', '123456789']) {
      fireEvent.change(year, { target: { value } });
      expect(screen.getByRole('alert')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'کپی' })).not.toBeInTheDocument();
    }
  });

  it('uses the current Tehran day on demand and does not auto-count an empty visit', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-20T20:30:01Z'));
    render(<DateConverterPage />);
    expect(complete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'امروز به وقت تهران' }));
    expect(screen.getByText('2026-03-21')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'میلادی به شمسی' }));
    fireEvent.click(screen.getByRole('button', { name: 'امروز به وقت تهران' }));
    expect(screen.getByText('1405/01/01')).toBeVisible();
  });

  it('splits a typed short day on blur and rejects surplus digits without copying a stale value', () => {
    render(<DateConverterPage />);
    const year = screen.getByLabelText('سال شمسی');
    fireEvent.change(year, { target: { value: '۱۴۰۳/۱/۱' } });
    fireEvent.blur(year);
    expect(screen.getByText('2024-03-20')).toBeVisible();
    for (const [part, value] of [
      ['روز شمسی', '۰۰۱'],
      ['ماه شمسی', '۰۰۱'],
      ['سال شمسی', '۰۱۴۰۳'],
    ] as const) {
      enterDate('شمسی', '۱۴۰۳', '۱', '۱');
      fireEvent.change(screen.getByLabelText(part), { target: { value } });
      expect(screen.getByRole('alert')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'کپی' })).not.toBeInTheDocument();
    }
  });

  it('shows valid historical dates and explains unsupported years', () => {
    render(<DateConverterPage />);
    enterDate('شمسی', '۹۷۸', '۱', '۱');
    expect(screen.getByText('1599-03-21')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'میلادی به شمسی' }));
    enterDate('میلادی', '۶۲۲', '۳', '۲۲');
    expect(screen.getByText('0001/01/01')).toBeVisible();
    enterDate('میلادی', '۶۲۲', '۳', '۲۱');
    expect(screen.getByRole('alert')).toHaveTextContent('بازه');
    expect(screen.queryByText('0001/01/01')).not.toBeInTheDocument();
  });

  it('reports clipboard rejection truthfully and copies only the numeric value on retry', async () => {
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<DateConverterPage />);
    enterDate('شمسی', '۱۴۰۳', '۱', '۱');
    const copy = screen.getByRole('button', { name: 'کپی' });
    fireEvent.click(copy);
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(expect.stringContaining('کپی انجام نشد'), 'error'),
    );
    expect(showToast).not.toHaveBeenCalledWith('کپی شد');
    fireEvent.click(copy);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('کپی شد'));
    expect(writeText).toHaveBeenLastCalledWith('2024-03-20');
  });
});
