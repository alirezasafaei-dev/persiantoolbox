import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi, expect, it } from 'vitest';
import FinancialDashboard from '@/components/features/finance/FinancialDashboard';

vi.mock('@/components/features/finance/SavedFinanceCalculations', () => ({
  default: () => <div>فهرست محلی</div>,
}));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
const title = 'نمونه آزمون خصوصی';
const sample = {
  id: '42b298fe-29aa-4016-b0d7-7b00bb4e70ac',
  title,
  scenario_type: 'loan',
  inputs: { months: 6 },
  outputs: {},
  notes: '',
  created_at: '1710100000000',
  updated_at: '1710800000000',
};
const good = (record = sample) => Response.json({ ok: true, scenarios: [record] });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('links to calculation, distinguishes browser saves, and renders the bigint timestamp returned by PostgreSQL', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => good()),
  );
  render(<FinancialDashboard />);
  expect(await screen.findByText(title)).toBeVisible();
  expect(screen.getByRole('link', { name: /سناریوی جدید/ })).toHaveAttribute('href', '/loan');
  expect(screen.getByText('فهرست محلی')).toBeVisible();
  expect(document.querySelector('time')).toHaveAttribute(
    'datetime',
    new Date(1710800000000).toISOString(),
  );
  expect(screen.getByRole('checkbox', { name: new RegExp(title) })).toBeVisible();
});

it('distinguishes outage and malformed data from an empty list and supports recovery', async () => {
  const click = userEvent.setup();
  const api = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ok: true, scenarios: {} }))
    .mockResolvedValueOnce(Response.json({ ok: true, scenarios: [] }));
  vi.stubGlobal('fetch', api);
  render(<FinancialDashboard />);
  for (let i = 0; i < 2; i++) {
    expect(await screen.findByRole('alert')).toHaveTextContent(/دریافت.*حساب/);
    expect(screen.queryByText(/هنوز سناریویی/)).toBeNull();
    expect(screen.getByText('فهرست محلی')).toBeVisible();
    await click.click(screen.getByRole('button', { name: 'تلاش مجدد' }));
  }
  expect(await screen.findByText(/هنوز سناریویی.*حساب/)).toBeVisible();
  expect(api).toHaveBeenCalledTimes(3);
});

it('keeps server data after cancellation and a rejected deletion, and only removes after a confirmed reply', async () => {
  const click = userEvent.setup();
  const api = vi
    .fn()
    .mockResolvedValueOnce(good())
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ok: false }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal('fetch', api);
  render(<FinancialDashboard />);
  const remove = () => screen.getByRole('button', { name: `حذف ${title}` });
  await screen.findByText(title);
  await click.click(remove());
  await click.click(screen.getByRole('button', { name: 'انصراف' }));
  expect(api).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 3; i++) {
    await click.click(remove());
    await click.click(screen.getByRole('button', { name: 'تأیید حذف از حساب' }));
    if (i < 2) {
      expect(await screen.findByRole('alert')).toHaveTextContent(/حذف نشد/);
      expect(screen.getByText(title)).toBeVisible();
    }
  }
  await waitFor(() => expect(screen.queryByText(title)).toBeNull());
  expect(api).toHaveBeenCalledTimes(4);
  expect(api).toHaveBeenLastCalledWith(
    `/api/financial/scenarios/${sample.id}`,
    expect.objectContaining({ method: 'DELETE' }),
  );
});

it('allows cancelling account removal from the keyboard without submitting it', async () => {
  const click = userEvent.setup();
  const api = vi.fn(async () => good());
  vi.stubGlobal('fetch', api);
  render(<FinancialDashboard />);
  const trigger = await screen.findByRole('button', { name: `حذف ${title}` });
  await click.click(trigger);
  expect(screen.getByRole('button', { name: 'انصراف' })).toHaveFocus();
  await click.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('button', { name: 'تأیید حذف از حساب' })).toBeNull();
  expect(api).toHaveBeenCalledTimes(1);
});

it('does not display errors from a prior account after a refresh overtakes a pending removal', async () => {
  const click = userEvent.setup();
  let resolve!: (value: Response) => void;
  const late = new Promise<Response>((done) => {
    resolve = done;
  });
  const api = vi
    .fn()
    .mockResolvedValueOnce(good())
    .mockReturnValueOnce(late)
    .mockResolvedValueOnce(
      good({ ...sample, id: 'c7c40eac-11f3-4664-919c-37824d18f219', title: 'سناریوی دوم' }),
    );
  vi.stubGlobal('fetch', api);
  render(<FinancialDashboard />);
  await click.click(await screen.findByRole('button', { name: `حذف ${title}` }));
  await click.click(screen.getByRole('button', { name: 'تأیید حذف از حساب' }));
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(await screen.findByText('سناریوی دوم')).toBeVisible();
  await act(async () => {
    resolve(new Response(null, { status: 503 }));
    await late;
  });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText(title)).toBeNull();
  expect(screen.getByText('سناریوی دوم')).toBeVisible();
});
