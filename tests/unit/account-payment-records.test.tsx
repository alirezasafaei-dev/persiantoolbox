import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import AccountPage from '@/components/features/monetization/AccountPage';
import PaymentHistoryTable from '@/components/features/monetization/PaymentHistoryTable';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
const createdAt = Date.UTC(2026, 1, 1);
const sale = {
  id: '88888888-0000-4000-8000-000000000001',
  amount: 49000,
  currency: 'TOMAN',
  method: 'zarinpal',
  planId: 'pack-3',
  status: 'completed',
  createdAt,
  completedAt: createdAt + 2000,
  delivered: true,
};
const records = (payments: unknown[], page = 1, hasMore = false) =>
  Response.json({ ok: true, payments, page, hasMore });
function serve(read: (path: string) => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.startsWith('/api/auth/me'))
      return Response.json({
        user: { id: 'qa', email: 'qa@example.invalid', createdAt },
        subscriptionState: 'verified',
        subscription: null,
        awaitingFulfillment: false,
      });
    if (path.startsWith('/api/payments/history')) return read(path);
    if (path === '/api/auth/sessions') return Response.json({ ok: true, sessions: [] });
    return Response.json({}, { status: 410 });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<AccountPage />);
  return fetchMock;
}
afterEach(() => vi.unstubAllGlobals());

it.each(['#payment-history', '#other'])(
  'keeps one payment target through loading, failure and retry and only follows its own fragment (%s)',
  (hash) => {
    const original = window.location.href;
    const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scroll,
    });
    try {
      window.history.replaceState(null, '', `/account${hash}`);
      const view = (loading: boolean, error: boolean) => (
        <PaymentHistoryTable
          paymentHistory={[]}
          paymentHistoryLoading={loading}
          paymentHistoryError={error}
          paymentPage={1}
          paymentHasMore={false}
          onPageChange={vi.fn()}
        />
      );
      const { rerender } = render(view(true, false));
      const target = document.getElementById('payment-history');
      expect(target).toContainElement(screen.getByText('تاریخچه پرداخت‌ها'));
      if (hash === '#payment-history') {
        expect(target).toHaveFocus();
        expect(scroll.mock.instances[0]).toBe(target);
        expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
      } else {
        expect(target).not.toHaveFocus();
      }
      rerender(view(false, true));
      expect(target).toContainElement(screen.getByRole('alert'));
      rerender(view(true, false));
      rerender(view(false, false));
      expect(target).toContainElement(screen.getByText('هنوز پرداختی ثبت نشده است.'));
      expect(scroll).toHaveBeenCalledTimes(hash === '#payment-history' ? 1 : 0);
    } finally {
      window.history.replaceState(null, '', original);
      if (previous) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', previous);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  },
);

it.each(['network', 'shape', 'denied'])(
  'does not present a missing ledger as zero purchases (%s) and retries without checkout',
  async (kind) => {
    let failed = true;
    const user = userEvent.setup();
    const events = serve(() => {
      if (!failed) return records([sale]);
      if (kind === 'network') throw Error('offline');
      return kind === 'denied'
        ? Response.json({ ok: false }, { status: 401 })
        : Response.json({ ok: true });
    });
    const retry = await screen.findByRole('button', { name: 'تلاش دوباره برای دریافت پرداخت‌ها' });
    expect(screen.queryByText('هنوز پرداختی ثبت نشده است.')).not.toBeInTheDocument();
    failed = false;
    await user.click(retry);
    expect(await screen.findByText(sale.id)).toBeVisible();
    expect(screen.getByText('تحویل ثبت شده است.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'دانلود رسید PDF' })).toBeEnabled();
    expect(
      events.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes('/api/subscription/')),
    ).toEqual([]);
  },
);

it('keeps confirmed payment separate from delivery and excludes unconfirmed receipts', async () => {
  const pending = {
    ...sale,
    id: '88888888-0000-4000-8000-000000000002',
    status: 'pending',
    completedAt: null,
  };
  const unconfirmed = {
    ...sale,
    id: '88888888-0000-4000-8000-000000000003',
    status: 'reconciliation_required',
  };
  serve(() => records([{ ...sale, delivered: false }, pending, unconfirmed]));
  const marker = await screen.findByText(sale.id);
  const confirmed = within(marker.closest('li')!);
  expect(confirmed.getByText(/تحویل خرید هنوز تأیید نشده/)).toBeVisible();
  expect(confirmed.getByRole('link', { name: 'پیگیری از پشتیبانی' })).toHaveAttribute(
    'href',
    '/support',
  );
  expect(screen.getAllByRole('button', { name: 'دانلود رسید PDF' })).toHaveLength(1);
  expect(screen.getByText(pending.id)).toBeVisible();
  expect(screen.getByText(unconfirmed.id)).toBeVisible();
});

it('keeps earlier receipts reachable and does not print an assumed currency', async () => {
  const user = userEvent.setup();
  const previous = { ...sale, id: '88888888-0000-4000-8000-000000000004', currency: 'UNKNOWN' };
  serve((path) => (path.includes('page=2') ? records([previous], 2) : records([sale], 1, true)));
  await user.click(await screen.findByRole('button', { name: 'پرداخت‌های قدیمی‌تر' }));
  const item = within((await screen.findByText(previous.id)).closest('li')!);
  expect(item.getByText('واحد مبلغ نیازمند بررسی است.')).toBeVisible();
  expect(item.queryByText(/تومان/)).toBeNull();
  expect(item.queryByRole('button', { name: 'دانلود رسید PDF' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'پرداخت‌های جدیدتر' }));
  expect(await screen.findByText(sale.id)).toBeVisible();
});
