import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UsersPage from '@/app/admin/users/page';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const empty = {
  users: [],
  total: 0,
  page: 0,
  limit: 50,
  totalPages: 0,
  stats: { total: 0, active: 0, banned: 0, premium: 0 },
};

describe('Admin users view', () => {
  it.each([
    ['role', 'فیلتر نقش کاربر', 'editor'],
    ['subscription', 'فیلتر نوع اشتراک', 'pro'],
    ['banned', 'فیلتر وضعیت مسدودی', 'true'],
    ['search', 'جستجوی ایمیل...', 'synthetic'],
  ])('starts at the first page when %s changes', async (filter, label, value) => {
    const fetch = vi.fn(async (_url: string) =>
      Response.json({ ...empty, total: 75, totalPages: 2, bannedAvailable: true }),
    );
    vi.stubGlobal('fetch', fetch);
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: '2' }));
    await screen.findByText('صفحه 2 از 2');

    const control =
      filter === 'search' ? screen.getByPlaceholderText(label) : screen.getByLabelText(label);
    fireEvent.change(control, { target: { value } });
    await waitFor(() => {
      const pages = fetch.mock.calls
        .map(([url]) => new URL(url, 'http://localhost').searchParams)
        .filter((params) => params.get(filter) === value)
        .map((params) => params.get('page'));
      expect(pages).toEqual(['0']);
    });
  });

  it('distinguishes an outage from an empty list and retries both reads', async () => {
    let outage = true;
    const fetch = vi.fn(async () =>
      outage
        ? Response.json({ ok: false, error: 'ADMIN_USERS_UNAVAILABLE' }, { status: 503 })
        : Response.json(empty),
    );
    vi.stubGlobal('fetch', fetch);

    render(<UsersPage />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('فهرست کاربران در دسترس نیست');
    expect(screen.queryByText('کاربری یافت نشد')).not.toBeInTheDocument();
    expect(screen.queryByText('0 نتیجه')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'خروجی CSV' })).toBeDisabled();

    outage = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('کاربری یافت نشد')).toBeInTheDocument();
    expect(screen.getByText('0 نتیجه')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('shows a changed role only after the server confirms the update', async () => {
    const user = {
      id: 'synthetic-user',
      email: 'synthetic@example.test',
      createdAt: '۱۴۰۵/۹/۱۵',
      role: 'user',
      banned: false,
      subscription: 'trial',
      subscriptionStatus: 'active',
      usageCount: 0,
      lastActive: '—',
    };
    const data = {
      ...empty,
      users: [user],
      total: 1,
      totalPages: 1,
      bannedAvailable: true,
      stats: { total: 1, active: 1, banned: 0, premium: 0 },
    };
    let reply: Response | null = null;
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return reply ?? Response.json({ ok: false }, { status: 500 });
      }
      return Response.json(data);
    });
    vi.stubGlobal('fetch', fetch);
    render(<UsersPage />);
    expect(await screen.findByText('synthetic@example.test')).toBeInTheDocument();
    expect(screen.queryByText('این بخش فقط برای مشاهده است.')).not.toBeInTheDocument();
    expect(
      screen.getByText('علامت مسدودی فقط در پنل ثبت می‌شود و دسترسی حساب را تغییر نمی‌دهد.'),
    ).toBeVisible();
    const role = screen.getByLabelText('تغییر نقش کاربر');
    fireEvent.change(role, { target: { value: 'editor' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('تغییر کاربر تأیید نشد');
    expect(role).toHaveValue('user');
    reply = Response.json({ ok: false });
    fireEvent.change(role, { target: { value: 'editor' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('تغییر کاربر تأیید نشد');
    expect(role).toHaveValue('user');
    reply = Response.json({ ok: true });
    user.role = 'editor';
    fireEvent.change(role, { target: { value: 'editor' } });
    await waitFor(() => expect(screen.getByLabelText('تغییر نقش کاربر')).toHaveValue('editor'));

    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    fireEvent.click(screen.getByRole('button', { name: 'ثبت علامت مسدودی' }));
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(3);
    confirm.mockReturnValue(true);
    reply = Response.json({ ok: false }, { status: 409 });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت علامت مسدودی' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('تغییر کاربر تأیید نشد');
    expect(screen.getByRole('button', { name: 'ثبت علامت مسدودی' })).toBeEnabled();
    reply = Response.json({ ok: true });
    user.banned = true;
    fireEvent.click(screen.getByRole('button', { name: 'ثبت علامت مسدودی' }));
    expect(await screen.findByRole('button', { name: 'حذف علامت مسدودی' })).toBeInTheDocument();
  });

  it('ignores a stale response after a newer filter has loaded', async () => {
    const row = (email: string, subscription: string) => ({
      id: email,
      email,
      createdAt: '۱۴۰۵/۹/۱۵',
      role: 'user',
      banned: false,
      subscription,
      subscriptionStatus: 'active',
      usageCount: 0,
      lastActive: '—',
    });
    let resolveOlder!: (response: Response) => void;
    const older = new Promise<Response>((resolve) => {
      resolveOlder = resolve;
    });
    const fetch = vi.fn(async (url: string) => {
      const plan = new URL(url, 'http://localhost').searchParams.get('subscription');
      if (plan === 'basic') {
        return older;
      }
      if (plan === 'pro') {
        return Response.json({
          ...empty,
          total: 1,
          users: [row('current@example.test', 'pro')],
        });
      }
      return Response.json(empty);
    });
    vi.stubGlobal('fetch', fetch);

    render(<UsersPage />);
    expect(await screen.findByText('کاربری یافت نشد')).toBeInTheDocument();
    const filters = screen.getByRole('combobox', { name: 'فیلتر نوع اشتراک' });
    fireEvent.change(filters, { target: { value: 'basic' } });
    fireEvent.change(filters, { target: { value: 'pro' } });
    expect(await screen.findByText('current@example.test')).toBeInTheDocument();

    await act(async () => {
      resolveOlder(
        Response.json({
          ...empty,
          total: 1,
          users: [row('stale@example.test', 'basic')],
        }),
      );
      await older;
    });
    expect(screen.queryByText('stale@example.test')).not.toBeInTheDocument();
    expect(screen.getByText('current@example.test')).toBeInTheDocument();
  });
  it('displays unavailable ban status without pretending users are unblocked', async () => {
    const data = {
      ...empty,
      users: [
        {
          id: 'legacy-user',
          email: 'legacy@example.test',
          createdAt: '۱۴۰۵/۹/۱۵',
          role: 'user',
          banned: null,
          subscription: 'basic',
          subscriptionStatus: 'active',
          usageCount: 0,
          lastActive: '—',
        },
      ],
      total: 1,
      totalPages: 1,
      bannedAvailable: false,
      stats: { total: 1, active: null, banned: null, premium: 1 },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(data)),
    );
    render(<UsersPage />);
    expect(await screen.findByText('legacy@example.test')).toBeInTheDocument();
    expect(
      await screen.findByText('وضعیت مسدودی در منبع دادهٔ فعلی در دسترس نیست.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'فیلتر وضعیت مسدودی' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /legacy@example\.test/ })).toBeEnabled();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('ignores a late response from a closed user detail panel', async () => {
    const user = (id: string) => ({
      id,
      email: `${id}@example.test`,
      createdAt: '—',
      role: 'user',
      banned: false,
      subscription: 'free',
      subscriptionStatus: '',
      usageCount: 0,
      lastActive: '—',
    });
    const earlier = user('earlier');
    const selected = user('selected');
    const detail = (row: typeof earlier, sessions: number) => ({
      user: row,
      subscription: null,
      payments: null,
      usage: null,
      sessions,
      recentHistory: null,
    });
    let resolveEarlier!: (response: Response) => void;
    const earlierRequest = new Promise<Response>((resolve) => {
      resolveEarlier = resolve;
    });
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith('/earlier')) return earlierRequest;
      if (url.endsWith('/selected')) return Response.json(detail(selected, 42));
      return Response.json({ ...empty, total: 2, totalPages: 1, users: [earlier, selected] });
    });
    vi.stubGlobal('fetch', fetch);

    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: /earlier@example\.test/ }));
    fireEvent.click(screen.getByRole('button', { name: /^بستن$/ }));
    fireEvent.click(screen.getByRole('button', { name: /selected@example\.test/ }));
    expect(await screen.findByText('42')).toBeVisible();

    await act(async () => {
      resolveEarlier(Response.json(detail(earlier, 19)));
      await earlierRequest;
    });
    expect(screen.getByText('42')).toBeVisible();
    expect(screen.queryByText('19')).not.toBeInTheDocument();
  });

  it('distinguishes a partial detail read failure from a recorded zero', async () => {
    const user = {
      id: 'target',
      email: 'target@example.test',
      createdAt: '—',
      role: 'user',
      banned: false,
      subscription: 'free',
      subscriptionStatus: '',
      usageCount: 0,
      lastActive: '—',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json(
          url.endsWith('/target')
            ? {
                user,
                subscription: null,
                payments: null,
                usage: { count: 0, tools: [] },
                sessions: 0,
                recentHistory: null,
              }
            : { ...empty, total: 1, totalPages: 1, users: [user] },
        ),
      ),
    );
    render(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: /target@example\.test/ }));
    expect(await screen.findByText('اطلاعات اشتراک در دسترس نیست.')).toBeInTheDocument();
    expect(screen.getByText('سابقهٔ فعالیت در دسترس نیست.')).toBeInTheDocument();
    expect(screen.getByText('پرداخت‌ها').parentElement).toHaveTextContent('ناموجود');
    expect(screen.getByText('نشست‌ها').parentElement).toHaveTextContent('0');
  });
});
