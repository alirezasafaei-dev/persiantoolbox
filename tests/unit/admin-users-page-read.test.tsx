import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

describe('Admin users read-only view', () => {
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

  it('does not render unverified role or ban mutation controls', async () => {
    const data = {
      ...empty,
      users: [
        {
          id: 'synthetic-user',
          email: 'synthetic@example.test',
          createdAt: '۱۴۰۵/۹/۱۵',
          role: 'user',
          banned: false,
          subscription: 'trial',
          subscriptionStatus: 'active',
          usageCount: 0,
          lastActive: '—',
        },
      ],
      total: 1,
      totalPages: 1,
      stats: { total: 1, active: 1, banned: 0, premium: 0 },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(data)),
    );
    render(<UsersPage />);
    expect(await screen.findByText('synthetic@example.test')).toBeInTheDocument();
    expect(screen.queryByLabelText('تغییر نقش کاربر')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^مسدود$/ })).not.toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: /legacy@example\.test/ })).toBeDisabled();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });
});
