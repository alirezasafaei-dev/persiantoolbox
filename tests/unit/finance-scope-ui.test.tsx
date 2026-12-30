import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import SavedFinanceCalculations from '@/components/features/finance/SavedFinanceCalculations';
import HistoryContent from '@/app/history/HistoryContent';
import SaveScenarioButton from '@/shared/ui/SaveScenarioButton';
import {
  saveFinanceCalculation,
  getSavedFinanceCalculations,
} from '@/shared/analytics/financeSaved';

const first = 'a'.repeat(64),
  second = 'b'.repeat(64);
const input = { tool: 'loan' as const, title: 'وام آزمایشی', summary: 'نتیجه اختصاصی' };
let owner = first;
const respond = () => Response.json({ ok: true, scope: owner });
const api = vi.fn(async () => respond());
beforeEach(() => {
  localStorage.clear();
  owner = first;
  api.mockReset();
  vi.stubGlobal('fetch', api);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('does not clear a different list when its owner changes after confirmation was requested', async () => {
  const click = userEvent.setup();
  await saveFinanceCalculation(input);
  owner = second;
  await saveFinanceCalculation({ ...input, title: 'عنوان دوم' });
  owner = first;
  render(<SavedFinanceCalculations tool="loan" />);
  await screen.findByText(input.title);
  await click.click(screen.getByRole('button', { name: 'پاک کردن این فهرست' }));
  owner = second;
  await click.click(screen.getByRole('button', { name: 'تأیید پاک کردن فهرست' }));
  await waitFor(() => expect(screen.queryByText(input.title)).toBeNull());
  expect(getSavedFinanceCalculations('loan', first)).toHaveLength(1);
  expect(getSavedFinanceCalculations('loan', second)).toHaveLength(1);
  expect(await screen.findByRole('alert')).toHaveTextContent(/تغییر|دوباره/);
});

it('masks notes during a new focus verification and never accepts a slow previous response', async () => {
  await saveFinanceCalculation(input);
  let resolve!: (value: Response) => void;
  const late = new Promise<Response>((done) => {
    resolve = done;
  });
  render(<SavedFinanceCalculations tool="loan" />);
  await screen.findByText(input.title);
  api.mockReturnValueOnce(late);
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(screen.queryByText(input.title)).toBeNull();
  owner = second;
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  const old = Response.json({ ok: true, scope: first });
  await act(async () => {
    resolve(old);
    await late;
  });
  expect(api.mock.calls.length).toBeGreaterThanOrEqual(4);
  expect(screen.queryByText(input.title)).toBeNull();
});

it('offers a retry instead of displaying private data when the scope request fails', async () => {
  const click = userEvent.setup();
  await saveFinanceCalculation(input);
  api.mockRejectedValueOnce(new Error('offline'));
  render(<SavedFinanceCalculations tool="loan" />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/ذخیره‌های این مرورگر/);
  expect(screen.queryByText(input.title)).toBeNull();
  await click.click(screen.getByRole('button', { name: 'تلاش مجدد برای نمایش ذخیره‌ها' }));
  expect(await screen.findByText(input.title)).toBeVisible();
});

it('prevents duplicate manual saves, reports rejection and preserves successful recovery', async () => {
  const click = userEvent.setup();
  let resolve!: (value: Response) => void;
  const late = new Promise<Response>((done) => {
    resolve = done;
  });
  api.mockReturnValueOnce(late);
  render(<SaveScenarioButton {...input} />);
  const button = screen.getByRole('button', { name: /ذخیره سناریو/ });
  await click.dblClick(button);
  expect(button).toBeDisabled();
  await act(async () => {
    resolve(new Response(null, { status: 503 }));
    await late;
  });
  expect(api).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole('alert')).toHaveTextContent(/ذخیره نشد/);
  expect(getSavedFinanceCalculations('loan', first)).toHaveLength(0);
  await click.click(button);
  expect(await screen.findByRole('status')).toHaveTextContent(/مرورگر ذخیره شد/);
  expect(getSavedFinanceCalculations('loan', first)).toHaveLength(1);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('does not silently clear new items outside of the confirmed selection', async () => {
  const click = userEvent.setup();
  await saveFinanceCalculation(input);
  render(<SavedFinanceCalculations tool="loan" />);
  await screen.findByText(input.title);
  await click.click(screen.getByRole('button', { name: 'پاک کردن این فهرست' }));
  const key = localStorage.key(0);
  if (!key) throw new Error('Expected browser storage');
  const previous = JSON.parse(localStorage.getItem(key) ?? 'null');
  localStorage.setItem(
    key,
    JSON.stringify([...previous, { ...previous[0], id: 'new-record', title: 'تازه' }]),
  );
  await click.click(screen.getByRole('button', { name: 'تأیید پاک کردن فهرست' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/تغییر|دوباره/);
  expect(getSavedFinanceCalculations('loan', first)).toHaveLength(2);
});

it('offers explicit access to all current browser saves even when signed out without merging old data', async () => {
  owner = 'guest';
  const click = userEvent.setup();
  await saveFinanceCalculation(input);
  const old = JSON.stringify([{ ...input, id: 'old', title: 'پیشین', createdAt: 1700000000000 }]);
  localStorage.setItem('persiantoolbox.finance.saved.v1', old);
  render(<HistoryContent />);
  expect(screen.queryByText(input.title)).toBeNull();
  await click.click(screen.getByRole('button', { name: 'نمایش ذخیره‌های مالی این مرورگر' }));
  expect(await screen.findByText(input.title)).toBeVisible();
  expect(screen.queryByText('پیشین')).toBeNull();
  await click.click(screen.getByRole('button', { name: 'پنهان کردن ذخیره‌های مالی' }));
  expect(screen.queryByText(input.title)).toBeNull();
  expect(localStorage.getItem('persiantoolbox.finance.saved.v1')).toBe(old);
});

it('withdraws a previous confirmation when the inputs change and keeps a direct link to the browser list', async () => {
  const click = userEvent.setup();
  const view = render(<SaveScenarioButton {...input} />);
  await click.click(screen.getByRole('button', { name: /ذخیره سناریو/ }));
  expect(await screen.findByRole('status')).toHaveTextContent(/مرورگر ذخیره شد/);
  expect(screen.getByRole('link', { name: /مدیریت ذخیره/ })).toHaveAttribute(
    'href',
    '/history#finance',
  );
  view.rerender(<SaveScenarioButton {...input} input={{ months: 8 }} />);
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByRole('button', { name: /ذخیره سناریو/ })).toBeEnabled();
});

it('requires explicit legacy opt-in and does not project an unowned record onto the authenticated list', async () => {
  const click = userEvent.setup();
  const legacy = JSON.stringify([
    { ...input, id: 'previous', title: 'قدیمی', createdAt: 1700000000000 },
  ]);
  localStorage.setItem('persiantoolbox.finance.saved.v1', legacy);
  await saveFinanceCalculation(input);
  render(<SavedFinanceCalculations />);
  await screen.findByText(input.title);
  expect(screen.queryByText('قدیمی')).toBeNull();
  await click.click(screen.getByRole('button', { name: 'نمایش ذخیره‌های قدیمی این مرورگر' }));
  expect(await screen.findByText('قدیمی')).toBeVisible();
  expect(screen.queryByText(input.title)).toBeNull();
  await click.click(screen.getByRole('button', { name: 'بازگشت به ذخیره‌های فعلی' }));
  expect(await screen.findByText(input.title)).toBeVisible();
  expect(screen.queryByText('قدیمی')).toBeNull();
  expect(localStorage.getItem('persiantoolbox.finance.saved.v1')).toBe(legacy);
});

it('moves to a safe choice and restores the active row on Escape, including list removal', async () => {
  const click = userEvent.setup();
  await saveFinanceCalculation(input);
  render(<SavedFinanceCalculations tool="loan" />);
  await screen.findByText(input.title);
  for (const name of [`حذف ${input.title}`, 'پاک کردن این فهرست']) {
    const trigger = screen.getByRole('button', { name });
    await click.click(trigger);
    expect(screen.getByRole('button', { name: 'انصراف' })).toHaveFocus();
    await click.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'انصراف' })).toBeNull();
    expect(getSavedFinanceCalculations('loan', first)).toHaveLength(1);
  }
});

it('does not contact the account service on a fresh financial tool page without scoped notes', async () => {
  localStorage.setItem(
    'persiantoolbox.finance.saved.v1',
    JSON.stringify([{ ...input, id: 'old', createdAt: 1700000000000 }]),
  );
  localStorage.setItem('persiantoolbox.finance.saved.v1:other', '[]');
  api.mockRejectedValueOnce(new Error('offline'));
  const { container } = render(<SavedFinanceCalculations tool="loan" />);
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(api).not.toHaveBeenCalled();
  expect(container).toBeEmptyDOMElement();
});

it('loads only the active owner after the first scoped record is saved in a different tab', async () => {
  const { container } = render(<SavedFinanceCalculations tool="loan" />);
  await act(async () => {});
  expect(api).not.toHaveBeenCalled();
  const key = `persiantoolbox.finance.saved.v1:${first}`;
  localStorage.setItem(
    key,
    JSON.stringify([{ ...input, id: 'first-record', createdAt: 1700000000000 }]),
  );
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key }));
  });
  expect(api).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(input.title)).toBeVisible();
  localStorage.removeItem(key);
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key }));
  });
  expect(container).toBeEmptyDOMElement();
  expect(api).toHaveBeenCalledTimes(1);
});
