import { act, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DateDifferencePage from '@/components/features/date-tools/DateDifference';
import { trackAnalyticsEvent } from '@/shared/analytics/events';
import { ANALYTICS_CONSENT_KEY, writeAnalyticsConsent } from '@/shared/consent/analyticsConsent';

vi.mock(import('@/shared/analytics/events'), async (importOriginal) => ({
  ...(await importOriginal()),
  trackAnalyticsEvent: vi.fn(),
}));

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('date difference regression coverage', () => {
  afterEach(() => window.localStorage.removeItem(ANALYTICS_CONSENT_KEY));

  function setConsent(granted: boolean) {
    writeAnalyticsConsent({
      analytics_storage: granted,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
      version: 'v2',
    });
  }

  it('calculates a date started before hydration without recording a funnel', async () => {
    const track = vi.mocked(trackAnalyticsEvent);
    track.mockClear();
    const container = document.createElement('div');
    container.innerHTML = renderToString(<DateDifferencePage />);
    document.body.append(container);
    const earlyInput = container.querySelector<HTMLInputElement>('#start-year');
    if (!earlyInput) {
      throw new Error('The server did not render the first date input');
    }
    earlyInput.value = '۱۴۰۵';
    setConsent(true);

    const root = hydrateRoot(container, <DateDifferencePage />);
    try {
      await act(async () => {});
      change('ماه تاریخ شروع', '۱');
      change('روز تاریخ شروع', '۱');
      change('سال تاریخ پایان', '۱۴۰۵');
      change('ماه تاریخ پایان', '۱');
      change('روز تاریخ پایان', '۱۱');
      expect(screen.getByText(/۱ هفته و ۳ روز/)).toBeVisible();
      expect(track).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it.each([false, true])(
    'does not record completion after late consent or renewed consent (initially granted: %s)',
    (initiallyGranted) => {
      const track = vi.mocked(trackAnalyticsEvent);
      track.mockClear();
      setConsent(initiallyGranted);
      render(<DateDifferencePage />);
      change('سال تاریخ شروع', '1405');
      expect(track).toHaveBeenCalledTimes(initiallyGranted ? 1 : 0);

      setConsent(false);
      setConsent(true);
      change('ماه تاریخ شروع', '1');
      change('روز تاریخ شروع', '1');
      change('سال تاریخ پایان', '1405');
      change('ماه تاریخ پایان', '1');
      change('روز تاریخ پایان', '2');
      expect(screen.getByText('نتیجه اختلاف دو تاریخ')).toBeInTheDocument();
      expect(track).toHaveBeenCalledTimes(initiallyGranted ? 1 : 0);
    },
  );

  it.each([true, false])(
    'respects consent at the first full-date entry when pasting and using today (granted: %s)',
    (granted) => {
      setConsent(granted);
      const track = vi.mocked(trackAnalyticsEvent);
      track.mockClear();
      render(<DateDifferencePage />);
      fireEvent.paste(screen.getByLabelText('سال تاریخ شروع'), {
        clipboardData: { getData: () => '۱۴۰۵/۰۱/۰۳' },
      });
      expect(track).toHaveBeenCalledTimes(granted ? 1 : 0);
      if (!granted) {
        setConsent(true);
      }
      fireEvent.click(screen.getByRole('button', { name: 'امروز برای تاریخ پایان' }));
      expect(screen.getByText('نتیجه اختلاف دو تاریخ')).toBeInTheDocument();
      change('روز تاریخ شروع', '۴');
      expect(track.mock.calls).toEqual(
        granted
          ? [
              ['tool_start', { tool_id: 'date-difference' }],
              ['tool_complete', { tool_id: 'date-difference' }],
            ]
          : [],
      );
    },
  );

  it('counts today as a start before the second date is entered', () => {
    setConsent(true);
    const track = vi.mocked(trackAnalyticsEvent);
    track.mockClear();
    render(<DateDifferencePage />);
    fireEvent.click(screen.getByRole('button', { name: 'امروز برای تاریخ شروع' }));
    expect(track.mock.calls).toEqual([['tool_start', { tool_id: 'date-difference' }]]);
  });

  it('records one start and one successful result without sending any date inputs', () => {
    setConsent(true);
    const track = vi.mocked(trackAnalyticsEvent);
    track.mockClear();
    render(<DateDifferencePage />);
    expect(track).not.toHaveBeenCalled();

    change('سال تاریخ شروع', '1405');
    expect(track.mock.calls).toEqual([['tool_start', { tool_id: 'date-difference' }]]);
    change('ماه تاریخ شروع', '1');
    change('روز تاریخ شروع', '1');
    change('سال تاریخ پایان', '1405');
    change('ماه تاریخ پایان', '1');
    change('روز تاریخ پایان', '32');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(track).toHaveBeenCalledTimes(1);

    change('روز تاریخ پایان', '2');
    change('روز تاریخ پایان', '3');
    change('روز تاریخ پایان', '32');
    change('روز تاریخ پایان', '4');
    expect(track.mock.calls).toEqual([
      ['tool_start', { tool_id: 'date-difference' }],
      ['tool_complete', { tool_id: 'date-difference' }],
    ]);
  });

  it.each([
    ['شمسی', '۱۴۰۵/۱/۱', '۱۴۰۵/۱/۱۱', '۱۰', '۱۱'],
    ['شمسی', '۱۴۰۵/۱/۱۱', '۱۴۰۵/۱/۱', '۱۰', '۱۱'],
    ['شمسی', '۱۴۰۳/۱۲/۳۰', '۱۴۰۴/۱/۱', '۱', '۲'],
    ['شمسی', '۱۴۰۵/۱/۱', '۱۴۰۵/۱/۱', '۰', '۱'],
    ['میلادی', '٢٠٢٤/٢/٢٨', '۲۰۲۴/۳/۱', '۲', '۳'],
    ['میلادی', '0099/12/31', '0100/1/1', '۱', '۲'],
  ])(
    'distinguishes elapsed and inclusive days in %s from %s to %s',
    (calendar, start, end, days, inclusive) => {
      render(<DateDifferencePage />);
      fireEvent.click(screen.getByRole('button', { name: `تاریخ ${calendar}` }));
      for (const [label, date] of [
        ['شروع', start],
        ['پایان', end],
      ] as const) {
        date
          .split('/')
          .forEach((value, i) => change(`${['سال', 'ماه', 'روز'][i]} تاریخ ${label}`, value));
      }
      expect(screen.getByText('روز دقیق').previousElementSibling?.textContent).toBe(days);
      expect(screen.getByText('با احتساب روز شروع و پایان').nextElementSibling?.textContent).toBe(
        `${inclusive} روز`,
      );
      change('ماه تاریخ پایان', '۱۳');
      expect(screen.queryByText('با احتساب روز شروع و پایان')).not.toBeInTheDocument();
    },
  );

  it('uses the device date at click time and keeps the other date intact', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 2, 21, 23, 58));
      render(<DateDifferencePage />);
      fireEvent.click(screen.getByRole('button', { name: 'امروز برای تاریخ شروع' }));
      expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue('۱۴۰۵');
      expect(screen.getByLabelText('روز تاریخ شروع')).toHaveValue('۱');
      vi.setSystemTime(new Date(2026, 2, 22, 0, 2));
      fireEvent.click(screen.getByRole('button', { name: 'امروز برای تاریخ پایان' }));
      expect(screen.getByLabelText('روز تاریخ پایان')).toHaveValue('۲');
      expect(screen.getByText('روز دقیق').previousElementSibling).toHaveTextContent('۱');
      fireEvent.click(screen.getByRole('button', { name: 'تاریخ شمسی' }));
      expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue('۱۴۰۵');
      fireEvent.click(screen.getByRole('button', { name: 'تاریخ میلادی' }));
      expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue('');
      fireEvent.click(screen.getByRole('button', { name: 'امروز برای تاریخ پایان' }));
      expect(screen.getByLabelText('سال تاریخ پایان')).toHaveValue('۲۰۲۶');
      expect(screen.getByLabelText('ماه تاریخ پایان')).toHaveValue('۳');
      expect(screen.getByLabelText('روز تاریخ پایان')).toHaveValue('۲۲');
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts a pasted year-first date and keeps invalid dates visible for correction', () => {
    render(<DateDifferencePage />);
    const paste = (field: string, value: string) =>
      fireEvent.paste(screen.getByLabelText(field), { clipboardData: { getData: () => value } });
    paste('سال تاریخ شروع', ' ۱۴۰۵/۰۱/۰۱ ');
    paste('روز تاریخ پایان', '١٤٠٥-۰۲-31');
    expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue('۱۴۰۵');
    expect(screen.getByLabelText('ماه تاریخ پایان')).toHaveValue('۰۲');
    expect(screen.getByText('روز دقیق').previousElementSibling).toHaveTextContent('۶۱');
    paste('ماه تاریخ شروع', '۱۴۰۵/۰۷/۳۱');
    expect(screen.getByLabelText('روز تاریخ شروع')).toHaveValue('۳۱');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('روز دقیق')).not.toBeInTheDocument();
    expect(paste('سال تاریخ شروع', '01/02/1405')).toBe(true);
    expect(paste('سال تاریخ شروع', '۱۴۰۵/۰۱-۰۳')).toBe(true);
    expect(paste('سال تاریخ شروع', '۱۴۰۵/۰۱/۰۳ متن')).toBe(true);
  });

  it.each(['۱٫۵', '1e3', '0x578', '۱۴۰۵/۱', '۱٬۴۰۵', '1405x'])(
    'rejects non-date numeric syntax without silently changing it: %s',
    (value) => {
      render(<DateDifferencePage />);
      change('سال تاریخ شروع', '1405');
      change('ماه تاریخ شروع', '1');
      change('روز تاریخ شروع', '1');
      change('سال تاریخ پایان', '1405');
      change('ماه تاریخ پایان', '1');
      change('روز تاریخ پایان', '2');
      expect(screen.getByText('نتیجه اختلاف دو تاریخ')).toBeInTheDocument();

      change('سال تاریخ شروع', value);

      expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
      expect(screen.queryByText('نتیجه اختلاف دو تاریخ')).not.toBeInTheDocument();
      expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue(value);
    },
  );

  it.each([
    ['jalali', ['۱۴۰۵', '۱', '۱', '۱۴۰۵', '۱', '۲'], '۱'],
    ['jalali', ['١٤٠٥', '١', '١', '١٤٠٥', '١', '٢'], '۱'],
    ['jalali', ['14۰۵', '٠۱', '1', '۱۴0۵', '۱', '۲'], '۱'],
    ['gregorian', ['۲۰۲۴', '۲', '۲۸', '۲۰۲۴', '۳', '۱'], '۲'],
    ['gregorian', ['٢٠٢٤', '٢', '٢٨', '٢٠٢٤', '٣', '١'], '۲'],
  ] as const)(
    'calculates %s dates entered with localized or mixed digits',
    (calendar, parts, days) => {
      render(<DateDifferencePage />);
      if (calendar === 'gregorian') {
        fireEvent.click(screen.getByRole('button', { name: 'تاریخ میلادی' }));
      }
      const labels = [
        'سال تاریخ شروع',
        'ماه تاریخ شروع',
        'روز تاریخ شروع',
        'سال تاریخ پایان',
        'ماه تاریخ پایان',
        'روز تاریخ پایان',
      ];
      labels.forEach((label, index) => change(label, parts[index] ?? ''));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('روز دقیق').previousElementSibling).toHaveTextContent(days);
      expect(screen.getByLabelText('سال تاریخ شروع')).toHaveValue(parts[0]);
    },
  );
  it.each([
    ['jalali', 'سال تاریخ شروع', '1405.5'],
    ['jalali', 'ماه تاریخ شروع', '1.5'],
    ['jalali', 'روز تاریخ شروع', '1.5'],
    ['gregorian', 'سال تاریخ شروع', '2026.5'],
    ['gregorian', 'ماه تاریخ شروع', '1.5'],
    ['gregorian', 'روز تاریخ شروع', '1.5'],
  ])('rejects a fractional date part in %s (%s)', (calendar, field, value) => {
    render(<DateDifferencePage />);
    if (calendar === 'gregorian') {
      fireEvent.click(screen.getByRole('button', { name: 'تاریخ میلادی' }));
    }
    const year = calendar === 'jalali' ? '1405' : '2026';
    change('سال تاریخ شروع', year);
    change('ماه تاریخ شروع', '1');
    change('روز تاریخ شروع', '1');
    change('سال تاریخ پایان', year);
    change('ماه تاریخ پایان', '1');
    change('روز تاریخ پایان', '2');
    expect(screen.getByText('نتیجه اختلاف دو تاریخ')).toBeInTheDocument();

    change(field, value);

    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
    expect(screen.queryByText('نتیجه اختلاف دو تاریخ')).not.toBeInTheDocument();
  });

  it('keeps focus on a date field while the user types multiple digits', () => {
    render(<DateDifferencePage />);

    const yearInput = screen.getByLabelText('سال تاریخ شروع');
    yearInput.focus();
    expect(yearInput).toHaveFocus();

    fireEvent.change(yearInput, { target: { value: '1' } });

    expect(screen.getByLabelText('سال تاریخ شروع')).toHaveFocus();
  });

  it('calculates an exact one-day difference for consecutive Jalali dates', () => {
    render(<DateDifferencePage />);

    change('سال تاریخ شروع', '1405');
    change('ماه تاریخ شروع', '1');
    change('روز تاریخ شروع', '1');
    change('سال تاریخ پایان', '1405');
    change('ماه تاریخ پایان', '1');
    change('روز تاریخ پایان', '2');

    expect(screen.getByText('نتیجه اختلاف دو تاریخ')).toBeInTheDocument();
    expect(screen.getByText('روز دقیق').previousElementSibling).toHaveTextContent('۱');
  });

  it('supports Gregorian leap-day boundaries', () => {
    render(<DateDifferencePage />);

    fireEvent.click(screen.getByRole('button', { name: 'تاریخ میلادی' }));
    change('سال تاریخ شروع', '2024');
    change('ماه تاریخ شروع', '2');
    change('روز تاریخ شروع', '28');
    change('سال تاریخ پایان', '2024');
    change('ماه تاریخ پایان', '3');
    change('روز تاریخ پایان', '1');

    expect(screen.getByText('روز دقیق').previousElementSibling).toHaveTextContent('۲');
  });

  it('rejects invalid calendar dates instead of producing a result', () => {
    render(<DateDifferencePage />);

    change('سال تاریخ شروع', '1405');
    change('ماه تاریخ شروع', '12');
    change('روز تاریخ شروع', '30');
    change('سال تاریخ پایان', '1405');
    change('ماه تاریخ پایان', '12');
    change('روز تاریخ پایان', '31');

    expect(screen.getByRole('alert')).toHaveTextContent('تاریخ واردشده معتبر نیست');
    expect(screen.queryByText('نتیجه اختلاف دو تاریخ')).not.toBeInTheDocument();
  });
});
