import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountPage from '@/components/features/monetization/AccountPage';
import { NOTIFICATION_STORAGE_KEY } from '@/components/features/monetization/account-utils';
import HistoryContent from '@/app/history/HistoryContent';
import { recordHistory } from '@/shared/history/recordHistory';
import { getUsageSnapshot, recordPageView, clearUsage } from '@/shared/analytics/localUsage';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

vi.mock('@/shared/hooks/usePricingConfig', async () => {
  const { mergePricingConfig, EMPTY_PRICING_OVERRIDES } =
    await import('@/lib/pricing/pricingConfig');
  return {
    usePricingConfig: () => ({
      pricing: mergePricingConfig(EMPTY_PRICING_OVERRIDES),
      loading: false,
      error: null,
    }),
  };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/shared/ui/toast-context', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

function account(id: string, subscribed = true) {
  const api = vi.fn(async (input: string, options?: RequestInit) => {
    const method = options?.method ?? 'GET';
    if (method !== 'GET') throw new Error('Unexpected write');
    if (input === '/api/auth/me?include=subscription') {
      return Response.json({
        ok: true,
        user: { id, email: `${id}@example.invalid`, createdAt: Date.now() - 3000 },
        subscriptionState: 'verified',
        awaitingFulfillment: false,
        subscription: subscribed
          ? {
              id: `s-${id}`,
              planId: 'pack-3',
              status: 'active',
              startedAt: Date.now() - 3000,
              expiresAt: Date.now() + 86400000,
            }
          : null,
      });
    }
    if (input.startsWith('/api/history')) return Response.json({ ok: false }, { status: 410 });
    if (input.startsWith('/api/payments/history')) {
      return Response.json({ ok: true, payments: [], page: 1, hasMore: false });
    }
    if (input === '/api/auth/sessions') return Response.json({ ok: true, sessions: [] });
    return Response.json({ ok: false }, { status: 404 });
  });
  vi.stubGlobal('fetch', api);
  return api;
}

async function openAccount(id = 'first', subscribed = true) {
  const api = account(id, subscribed);
  const view = render(<AccountPage />);
  await screen.findByText(`${id}@example.invalid`);
  return { api, view };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('account and this browser are separate', () => {
  it.each([true, false])(
    'discloses disabled history without the sample form or an upgrade promise (%s)',
    async (subscribed) => {
      const { api } = await openAccount('first', subscribed);
      await screen.findByText(/ثبت خودکار تاریخچه.*غیرفعال/);
      expect(
        screen.queryByText(/ثبت نمونه|پاکسازی تاریخچه|برای مشاهده تاریخچه، ابتدا اشتراک/),
      ).toBeNull();
      expect(screen.queryByText('دریافت تاریخچه با خطا مواجه شد.')).toBeNull();
      expect(api.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(
        true,
      );
      expect(api.mock.calls.filter(([url]) => url.startsWith('/api/history'))).toHaveLength(
        subscribed ? 1 : 0,
      );
    },
  );

  it('does not send input or output for a disabled history feature, even with a readable cookie', async () => {
    const api = account('first');
    document.cookie = 'pt_session=synthetic; path=/';
    try {
      await recordHistory({
        tool: 'image',
        inputSummary: 'sample.png',
        outputSummary: 'converted.webp',
      });
      expect(api).not.toHaveBeenCalled();
    } finally {
      document.cookie = 'pt_session=; max-age=0; path=/';
    }
  });

  it('links to real finance destinations and distinguishes local history', async () => {
    await openAccount();
    const group = screen.getByRole('heading', { name: 'دسترسی سریع' }).closest('section');
    if (!group) throw new Error('Missing quick access section');
    const links = within(group).getAllByRole('link');
    expect(links).toHaveLength(6);
    expect(new Set(links.map((a) => a.getAttribute('href')))).toEqual(
      new Set([
        '/dashboard/financial',
        '/tools?category=finance-tools',
        '/history',
        '/favorites',
        '/subscription',
        '/blog',
      ]),
    );
    expect(within(group).getByRole('link', { name: /تاریخچه.*مرورگر/ })).toBeVisible();
  });

  it('never counts visits as account work, hides shared visits until requested and allows clearing them', async () => {
    const click = userEvent.setup();
    const slug = '/validation-tools/mobile';
    const name = getToolByPathOrThrow(slug).title;
    localStorage.setItem(
      'persian-tools.usage.v1',
      JSON.stringify({
        totalViews: 8,
        lastUpdated: 1710800000000,
        paths: { [slug]: 2, '/account': 3, '/trust': 2, '/text-tools/resume-builder': 1 },
      }),
    );
    localStorage.setItem(
      'persian-tools.usage.path-views.v1',
      JSON.stringify({ [slug]: 1710700000000, '/account': 1710800000000 }),
    );
    const { view } = await openAccount();
    expect(screen.queryByText(/ابزارهای استفاده‌شده|گزارش‌های تولیدشده|∞/)).toBeNull();
    expect(screen.queryByText(name)).toBeNull();
    await click.click(screen.getByRole('button', { name: 'نمایش بازدیدهای این مرورگر' }));
    const visits = screen.getByRole('region', { name: 'بازدیدهای این مرورگر' });
    expect(within(visits).getAllByText(name).length).toBeGreaterThan(0);
    expect(
      within(visits)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toContain(slug);
    expect(within(visits).queryByRole('link', { name: /trust|account|رزومه/ })).toBeNull();
    const d = visits.querySelector('time');
    expect(d).toHaveAttribute('datetime', new Date(1710700000000).toISOString());
    view.unmount();
    await openAccount('second');
    expect(screen.queryByText(name)).toBeNull();
    await click.click(screen.getByRole('button', { name: 'نمایش بازدیدهای این مرورگر' }));
    await click.click(screen.getByRole('button', { name: 'پاک کردن بازدیدهای این مرورگر' }));
    await click.click(screen.getByRole('button', { name: 'تأیید پاک کردن بازدیدها' }));
    expect(screen.queryByText(name)).toBeNull();
    expect(localStorage.getItem('persian-tools.usage.path-views.v1')).toBeNull();
    expect(localStorage.getItem('persian-tools.usage.v1')).toBeNull();
  });

  it('scopes email preferences, reopens and resets them without subscribing or reading the unowned value', async () => {
    const click = userEvent.setup();
    const legacy = JSON.stringify({
      emailNotifications: false,
      historyReminders: false,
      pushNotifications: true,
    });
    localStorage.setItem(NOTIFICATION_STORAGE_KEY, legacy);
    const email = () => screen.getByRole('switch', { name: 'اعلان‌های ایمیلی' });
    const a = await openAccount();
    expect(screen.getByText(/فقط در همین مرورگر.*ارسال/)).toBeVisible();
    const initial = email().getAttribute('aria-checked');
    expect(initial).toBe('true');
    await click.click(email());
    expect(email()).toHaveAttribute('aria-checked', 'false');
    a.view.unmount();
    const b = await openAccount('second');
    expect(email()).toHaveAttribute('aria-checked', 'true');
    b.view.unmount();
    const again = await openAccount();
    expect(email()).toHaveAttribute('aria-checked', 'false');
    await click.click(screen.getByRole('button', { name: 'حذف ترجیحات محلی' }));
    expect(email()).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem(NOTIFICATION_STORAGE_KEY)).toEqual(legacy);
    for (const fixture of [a, b, again])
      expect(
        fixture.api.mock.calls.every(([, init]) => !init?.method || init.method === 'GET'),
      ).toBe(true);
  });

  it('leaves the switch unchanged and offers retry when saving fails', async () => {
    const click = userEvent.setup();
    await openAccount();
    const email = screen.getByRole('switch', { name: 'اعلان‌های ایمیلی' });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    await click.click(email);
    expect(await screen.findByText(/ترجیحات.*ذخیره نشد/)).toBeVisible();
    expect(email).toHaveAttribute('aria-checked', 'true');
    write.mockRestore();
    await click.click(email);
    expect(email).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText(/ترجیحات.*ذخیره نشد/)).toBeNull();
  });

  it('shows legacy local summaries only on request, and clears them independently', async () => {
    const click = userEvent.setup();
    const key = 'persian-tools.history.v1';
    localStorage.setItem(
      key,
      JSON.stringify([
        {
          id: 'one',
          tool: 'sample',
          timestamp: 1710700000000,
          inputSummary: 'never render',
          outputSummary: 'old sample',
        },
      ]),
    );
    render(<HistoryContent />);
    expect(screen.queryByText('old sample')).toBeNull();
    await click.click(screen.getByRole('button', { name: 'نمایش تاریخچه قدیمی این مرورگر' }));
    expect(screen.getByText('old sample')).toBeVisible();
    expect(screen.queryByText('never render')).toBeNull();
    await click.click(screen.getByRole('button', { name: 'پاک کردن تاریخچه قدیمی' }));
    await click.click(screen.getByRole('button', { name: 'تأیید پاک کردن تاریخچه' }));
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('records stable times per path, respects the daily window and forgets the window on clear', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1710700000000);
    recordPageView('/loan');
    vi.advanceTimersByTime(60000);
    recordPageView('/interest');
    recordPageView('/loan');
    const before = getUsageSnapshot();
    expect(before.totalViews).toBe(2);
    expect(before).toMatchObject({
      viewedAt: { '/loan': 1710700000000, '/interest': 1710700060000 },
    });
    vi.advanceTimersByTime(30000);
    expect(getUsageSnapshot()).toEqual(before);
    clearUsage();
    recordPageView('/loan');
    expect(getUsageSnapshot().totalViews).toBe(1);
  });

  it('tolerates blocked browser storage and does not keep private routes', () => {
    recordPageView('/account');
    recordPageView('/admin/users');
    recordPageView('/loan?private=query');
    expect(getUsageSnapshot().totalViews).toBe(0);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Unavailable', 'SecurityError');
    });
    expect(() => recordPageView('/loan')).not.toThrow();
  });
});

describe('confirmed logout', () => {
  it.each(['rejected', 'offline', 'bad reply'])(
    'does not claim to be signed out on a %s response, can retry',
    async (failure) => {
      const click = userEvent.setup();
      const { api } = await openAccount();
      const exit = () => screen.getByRole('button', { name: 'خروج' });
      const original = api.getMockImplementation();
      if (!original) throw new Error('Missing test API');
      let attempts = 0;
      api.mockImplementation(async (input, options) => {
        if (input !== '/api/auth/logout') return original(input, options);
        expect(options?.method).toBe('POST');
        attempts++;
        if (attempts === 1) {
          if (failure === 'offline') throw new Error('test network');
          return Response.json({ ok: false }, { status: failure === 'rejected' ? 503 : 200 });
        }
        return Response.json({ ok: true });
      });
      await click.click(exit());
      expect(await screen.findByText(/خروج.*تأیید نشد/)).toBeVisible();
      expect(screen.queryByRole('heading', { name: 'ورود به حساب' })).toBeNull();
      expect(exit()).toBeEnabled();
      await click.click(exit());
      expect(await screen.findByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
      expect(attempts).toBe(2);
    },
  );
  it('recovers a lost successful reply only when the server confirms the session is gone', async () => {
    const click = userEvent.setup();
    const { api } = await openAccount();
    const original = api.getMockImplementation();
    if (!original) throw new Error('Missing test API');
    let checked = 0;
    api.mockImplementation(async (input, options) => {
      if (input === '/api/auth/logout') throw new Error('lost response');
      if (input.startsWith('/api/auth/me')) {
        checked++;
        return Response.json({ ok: false }, { status: 401 });
      }
      return original(input, options);
    });
    await click.click(screen.getByRole('button', { name: 'خروج' }));
    expect(await screen.findByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
    expect(checked).toBe(1);
  });
  it('serializes an in-flight sign-out', async () => {
    const click = userEvent.setup();
    const { api } = await openAccount();
    let done!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      done = resolve;
    });
    const original = api.getMockImplementation();
    if (!original) throw new Error('Missing test API');
    api.mockImplementation((input, options) =>
      input === '/api/auth/logout' ? pending : original(input, options),
    );
    const logout = screen.getByRole('button', { name: 'خروج' });
    await click.dblClick(logout);
    const calls = api.mock.calls.filter(([url]) => url === '/api/auth/logout');
    done(Response.json({ ok: true }));
    expect(await screen.findByRole('heading', { name: 'ورود به حساب' })).toBeVisible();
    expect(calls).toHaveLength(1);
  });
});
