import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DurationConverter from '@/components/features/date-tools/DurationConverter';
import { ANALYTICS_CONSENT_KEY } from '@/shared/consent/analyticsConsent';
import { trackAnalyticsEvent } from '@/shared/analytics/events';
import type * as Analytics from '@/shared/analytics/events';
import { ToastContext } from '@/shared/ui/toast-context';

vi.mock('@/shared/analytics/events', async (importOriginal) => ({
  ...(await importOriginal<typeof Analytics>()),
  trackAnalyticsEvent: vi.fn(),
}));

const toast = vi.fn();
function setup() {
  render(
    <ToastContext.Provider value={{ showToast: toast }}>
      <DurationConverter />
    </ToastContext.Provider>,
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
function grant() {
  window.localStorage.setItem(
    ANALYTICS_CONSENT_KEY,
    JSON.stringify({ version: 'v2', analytics_storage: true }),
  );
}
afterEach(() => {
  window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('interactive duration conversion', () => {
  it('distinguishes a rounded year from an exact week count, and refreshes on swap and year choice', () => {
    setup();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    change('مقدار زمان', '۵۲');
    fireEvent.click(button('تبدیل'));
    const answer = () => within(screen.getByRole('status'));
    expect(answer().getByText('حدود ۰٫۹۹۶۵۹۸۱۵۱ سال')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('۳۶۴ روز');
    change('مبنای سال و ماه', 'common');
    expect(answer().getByText('حدود ۰٫۹۹۷۲۶۰۲۷۴ سال')).toBeVisible();
    fireEvent.click(button('جابه‌جایی واحدها'));
    expect(screen.getByLabelText('مقدار زمان')).toHaveValue('۵۲');
    expect(answer().getByText('حدود ۲٬۷۱۱٫۴۲۸۵۷۱۴۲۹ هفته')).toBeVisible();
    expect(trackAnalyticsEvent).not.toHaveBeenCalled();
  });

  it('does not retain or copy stale results and validates before completing', () => {
    grant();
    setup();
    change('مقدار زمان', '۱٬۲');
    fireEvent.click(button('تبدیل'));
    expect(screen.getByRole('alert')).toHaveTextContent('عدد نامنفی');
    expect(screen.getByLabelText('مقدار زمان')).toHaveFocus();
    expect(trackAnalyticsEvent).toHaveBeenCalledTimes(1);
    change('مقدار زمان', '١٥');
    change('از واحد', 'day');
    change('به واحد', 'week');
    fireEvent.click(button('تبدیل'));
    expect(screen.getByRole('status')).toHaveTextContent('۲ هفته و ۱ روز');
    change('مقدار زمان', '16');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'کپی نتیجه' })).not.toBeInTheDocument();
    fireEvent.click(button('تبدیل'));
    expect(screen.getByRole('status')).toHaveTextContent('۲ هفته و ۲ روز');
    fireEvent.click(button('پاک کردن'));
    expect(screen.getByLabelText('مقدار زمان')).toHaveValue('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    const meta = { tool_id: 'duration-converter', category: 'date-tools' };
    expect(vi.mocked(trackAnalyticsEvent).mock.calls).toEqual([
      ['tool_start', meta],
      ['tool_complete', meta],
    ]);
  });

  it('preserves a selectable answer after clipboard denial and includes the convention when copied', async () => {
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error('blocked'))
      .mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    setup();
    change('مقدار زمان', '۱');
    change('از واحد', 'year');
    change('به واحد', 'day');
    change('مبنای سال و ماه', 'leap');
    fireEvent.click(button('تبدیل'));
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(button('کپی نتیجه'));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.stringContaining('کپی انجام نشد'), 'error'),
    );
    expect(screen.getByRole('status')).toHaveTextContent('۳۶۶ روز');
    fireEvent.click(button('کپی نتیجه'));
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith('کپی شد'));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/۱ سال.*۳۶۶ روز.*کبیسه/));
  });

  it('does not track an attempt begun without consent when permission arrives later', () => {
    setup();
    change('مقدار زمان', '۳');
    grant();
    fireEvent.click(button('تبدیل'));
    expect(screen.getByRole('status')).toHaveTextContent('۳ هفته');
    expect(trackAnalyticsEvent).not.toHaveBeenCalled();
  });
});
