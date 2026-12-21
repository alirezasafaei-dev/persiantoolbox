import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SalaryPage from '@/components/features/salary/SalaryPage';

const actions = vi.hoisted(() => ({
  save: vi.fn(),
  toast: vi.fn(),
  track: vi.fn(),
  params: new URLSearchParams(),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => actions.params }));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: actions.toast }) }));
vi.mock('@/shared/analytics/financeSaved', () => ({ saveFinanceCalculation: actions.save }));
vi.mock('@/shared/analytics/events', () => ({
  trackAnalyticsEvent: actions.track,
  ANALYTICS_EVENTS: { TOOL_COMPLETE: 'complete' },
}));
vi.mock('@/components/features/finance/SavedFinanceCalculations', () => ({ default: () => null }));
vi.mock('@/components/ui/ShareResult', () => ({ default: () => null }));

const copy = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => {
  copy.mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
});
afterEach(() => {
  actions.params.delete('mode');
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function fill(name: RegExp, value: string) {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

function check(name: RegExp) {
  fireEvent.click(screen.getByRole('checkbox', { name }));
}

async function checkExports(fields: Record<string, string>) {
  const blobUrl = vi.fn((_file: Blob) => 'blob:local-output');
  const revoked = vi.fn();
  class OutputUrl extends URL {
    static override createObjectURL = blobUrl;
    static override revokeObjectURL = revoked;
  }
  vi.stubGlobal('URL', OutputUrl);
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const write = vi.fn<(html: string) => void>();
  const print = vi.fn();
  vi.spyOn(window, 'open').mockReturnValue({
    document: { write, close: vi.fn() },
    print,
  } as unknown as Window);
  click('دانلود CSV');
  click('فیش حقوقی');
  click('چاپ / PDF');
  await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
  expect(download).toHaveBeenCalledOnce();
  expect(revoked).toHaveBeenCalledWith('blob:local-output');
  const blob = blobUrl.mock.calls[0]?.[0];
  if (!blob) throw new Error('No CSV was offered');
  const csv = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('CSV not readable'));
    reader.readAsText(blob);
  });
  for (const [label, value] of Object.entries(fields)) {
    expect(csv).toContain(`"${label}","${value}"`);
  }
  const net = csv.match(/^"حقوق خالص","([^"]+)"/m)?.[1];
  if (!net) throw new Error('Missing net salary in CSV');
  for (const [html] of write.mock.calls) {
    expect(html).toContain(net);
    expect(html).not.toMatch(/undefined|NaN/);
  }
  return csv;
}

describe('salary calculation and export consistency', () => {
  it('propagates edits to all three outputs, copies the displayed amounts and resets the form', async () => {
    render(<SalaryPage />);
    expect(actions.track).not.toHaveBeenCalled();
    fill(/حقوق پایه \(تومان\)/, '۳۴۰۰۰۰۰۰');
    fill(/روزهای کاری/, '۲۹');
    fill(/سابقه کار/, '۲');
    fill(/ساعات اضافه کاری/, '۳');
    fill(/اضافه کاری شب/, '۱');
    fill(/اضافه کاری تعطیل/, '۱');
    fill(/روزهای ماموریت/, '۲');
    fill(/سابقه پرداخت بیمه/, '۹۰۰');
    fill(/تعداد فرزند/, '۱');
    click(/تنظیمات بیشتر/);
    check(/متاهل هستم/);
    check(/بن کارگری/);
    check(/کمک هزینه حمل/);
    fill(/سایر مزایا/, '۲۰۰۰۰۰');
    fill(/سایر کسورات/, '۱۰۰۰۰۰');
    click('محاسبه مجدد');
    expect(screen.queryByRole('alert')).toBeNull();
    click('نمایش جزئیات');
    click('مخفی کردن جزئیات');
    click('ذخیره محاسبه');
    expect(actions.save).toHaveBeenCalledWith(
      expect.objectContaining({ tool: 'salary', title: 'سناریوی محاسبه حقوق' }),
    );
    expect(actions.track).toHaveBeenCalledExactlyOnceWith('complete', {
      tool_id: 'salary',
      category: 'finance',
      mode: 'gross-to-net',
    });
    const csv = await checkExports({
      'حقوق پایه': '34000000',
      'روزهای کاری': '29',
      'وضعیت تأهل': 'متأهل',
      'تعداد فرزندان': '1',
      'سابقه پرداخت بیمه (روز)': '900',
    });

    for (const name of ['کپی حقوق ناخالص', 'کپی مجموع کسورات', 'کپی حقوق خالص']) click(name);
    expect(copy).toHaveBeenCalledTimes(3);
    for (const [text] of copy.mock.calls) {
      expect(csv).toContain(text.replace(' تومان', ''));
    }
    await waitFor(() => expect(actions.toast).toHaveBeenCalledWith('حقوق خالص کپی شد', 'success'));
    click('بازنشانی فرم');
    expect(screen.getByRole('checkbox', { name: /متاهل هستم/ })).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: /روزهای کاری/ })).toHaveValue('30');
  });

  it('recalculates child allowance when insured days change in gross-to-net mode', async () => {
    render(<SalaryPage />);
    fill(/تعداد فرزند/, '۱');
    fill(/سابقه پرداخت بیمه/, '۷۱۹');
    click('کپی حقوق ناخالص');
    fill(/سابقه پرداخت بیمه/, '۷۲۰');
    click('کپی حقوق ناخالص');
    fill(/سابقه پرداخت بیمه/, '۷۱۹');
    click('کپی حقوق ناخالص');
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(3));
    const amounts = copy.mock.calls.map(([text]) => text);
    expect(amounts[0]).not.toEqual(amounts[1]);
    expect(amounts[2]).toBe(amounts[0]);
  });

  it('honors a reverse-calculation link and exports net input without a stale base amount', async () => {
    actions.params.set('mode', 'net-to-gross');
    render(<SalaryPage />);
    fill(/حقوق خالص \(تومان\)/, '۳۰۰۰۰۰۰۰');
    click('محاسبه سریع');
    const csv = await checkExports({ 'حقوق خالص': '30000000' });
    expect(csv).not.toContain('"حقوق پایه"');
    copy.mockRejectedValueOnce(new Error('not allowed'));
    click('کپی حقوق خالص');
    await waitFor(() => expect(actions.toast).toHaveBeenCalledWith('کپی انجام نشد', 'error'));
  });

  it('keeps minimum-wage results and exports separate from the prior salary mode', async () => {
    render(<SalaryPage />);
    click(/^حداقل دستمزد/);
    expect(screen.queryByRole('textbox', { name: /حقوق پایه/ })).toBeNull();
    expect(screen.getByRole('region', { name: 'نتیجه محاسبه حداقل دستمزد' })).toBeVisible();
    click('ذخیره محاسبه');
    expect(actions.save).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'سناریوی حداقل دستمزد' }),
    );
    click('کپی همه اطلاعات حداقل دستمزد');
    const csv = await checkExports({});
    const text = copy.mock.calls[0]?.[0];
    expect(text).toContain('حقوق پایه: ');
    expect(text).toContain('حقوق خالص: ');
    const inputs = csv.split('نتیجه محاسبه')[0];
    expect(inputs).not.toMatch(/حقوق پایه|حقوق خالص/);
    for (const line of text?.split('\n') ?? []) {
      expect(csv).toContain(line.split(': ')[1]);
    }
  });

  it('applies defaults to cleared optional inputs in each mode and excludes them from exports', async () => {
    render(<SalaryPage />);
    click(/تنظیمات بیشتر/);
    for (const label of [
      /روزهای کاری/,
      /سابقه کار/,
      /ساعات اضافه کاری/,
      /اضافه کاری شب/,
      /اضافه کاری تعطیل/,
      /روزهای ماموریت/,
      /تعداد فرزند/,
      /سابقه پرداخت بیمه/,
      /سایر مزایا/,
      /سایر کسورات/,
    ])
      fill(label, '');
    expect(screen.getByRole('region', { name: 'نتیجه محاسبه حقوق' })).toBeVisible();
    click(/^حقوق خالص به ناخالص/);
    expect(screen.getByRole('region', { name: 'نتیجه محاسبه حقوق' })).toBeVisible();
    click(/^حداقل دستمزد/);
    expect(screen.getByRole('region', { name: 'نتیجه محاسبه حداقل دستمزد' })).toBeVisible();
    const csv = await checkExports({});
    const inputs = csv.split('نتیجه محاسبه')[0];
    expect(inputs).not.toMatch(/روزهای کاری|تعداد فرزندان|بیمه/);
    expect(csv).not.toMatch(/NaN|undefined/);
  });

  it('does not present old results for missing input or unsupported regional treatment', () => {
    render(<SalaryPage />);
    fill(/حقوق پایه \(تومان\)/, '');
    expect(screen.getByRole('alert')).toHaveTextContent('حقوق پایه');
    expect(screen.queryByRole('button', { name: 'ذخیره محاسبه' })).toBeNull();
    click('بازنشانی فرم');
    click(/تنظیمات بیشتر/);
    check(/منطقه‌ای/);
    expect(screen.getByRole('alert')).toHaveTextContent(/منطقه/);
    expect(screen.queryByRole('button', { name: 'کپی حقوق خالص' })).toBeNull();
    check(/منطقه‌ای/);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'کپی حقوق خالص' })).toBeEnabled();
  });
});
