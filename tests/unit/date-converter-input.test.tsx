import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateConverterPage from '@/components/features/date-tools/DateConverter';

vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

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

    fireEvent.click(screen.getByRole('button', { name: 'میلادی → شمسی' }));
    enterDate('میلادی', '٢٠٢٦', '٠٣', '٢١');
    expect(screen.getByText('1405/01/01')).toBeVisible();

    fireEvent.change(screen.getByLabelText('سال میلادی'), { target: { value: '2e3' } });
    expect(screen.queryByText('1405/01/01')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
  });
});
