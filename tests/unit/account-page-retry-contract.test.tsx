import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountPage from '@/components/features/monetization/AccountPage';

// Pricing is a separate request. Keep account retry sequences scoped to their original endpoints.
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

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

function activeSubscriptionPayload() {
  return {
    user: { id: 'u-1', email: 'user@example.com', createdAt: Date.now() - 1000 },
    subscriptionState: 'verified',
    awaitingFulfillment: false,
    subscription: {
      id: 'sub-1',
      planId: 'basic-monthly',
      status: 'active',
      startedAt: Date.now() - 86_400_000,
      expiresAt: Date.now() + 86_400_000,
    },
  };
}

describe('AccountPage retry/state contract', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows login section when /api/auth/me returns 401', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    vi.stubGlobal('fetch', fetchMock);

    render(<AccountPage />);

    expect(await screen.findByRole('heading', { name: 'ورود به حساب' })).toBeInTheDocument();
  });

  it('shows account load error when /api/auth/me returns 500', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);

    render(<AccountPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'بارگذاری اطلاعات حساب با خطا مواجه شد.',
    );
  });

  it('shows account recovery notice after retrying transient /api/auth/me failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => activeSubscriptionPayload(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ entries: [] }),
      });

    vi.stubGlobal('fetch', fetchMock);

    render(<AccountPage />);

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'تلاش مجدد' }));

    expect(
      await screen.findByText('ارتباط مجدد برقرار شد و اطلاعات حساب بازیابی شد.'),
    ).toBeInTheDocument();
  });

  it('shows account load error when /api/auth/me request times out', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const signal = init?.signal;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AccountPage />);

    await act(async () => {
      vi.advanceTimersByTime(8500);
    });
    vi.useRealTimers();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'بارگذاری اطلاعات حساب با خطا مواجه شد.',
    );
  });

  it('shows history error when /api/history returns 402 for active subscription', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => activeSubscriptionPayload(),
        };
      }
      if (url.includes('/api/auth/sessions')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, sessions: [] }) };
      }
      if (url.includes('/api/payments/history')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, payments: [], page: 1, hasMore: false }),
        };
      }
      if (url.includes('/api/history')) {
        return {
          ok: false,
          status: 402,
        };
      }
      return {
        ok: false,
        status: 500,
      };
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<AccountPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('دریافت تاریخچه با خطا مواجه شد.');
  });
});

it('offers a pricing continuation after the account session is confirmed', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input) === '/api/auth/me?include=subscription'
      ? { ok: true, json: async () => activeSubscriptionPayload() }
      : { ok: true, json: async () => ({ payments: [], entries: [] }) },
  );
  vi.stubGlobal('fetch', fetchMock);

  try {
    render(<AccountPage fromPricing />);
    expect(await screen.findByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toHaveAttribute(
      'href',
      '/pricing',
    );
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/subscription/checkout');
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([
  ['verified', true, /پرداخت قبلی نیاز به بررسی دارد/],
  ['unavailable', false, /وضعیت اشتراک قابل تأیید نیست/],
])('blocks pricing continuation and checkout in %s state (%s)', async (state, awaiting, notice) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes('/api/auth/me')
      ? {
          ok: true,
          json: async () => ({
            ...activeSubscriptionPayload(),
            subscription: null,
            subscriptionState: state,
            awaitingFulfillment: awaiting,
          }),
        }
      : { ok: true, json: async () => ({ payments: [], entries: [] }) },
  );
  vi.stubGlobal('fetch', fetchMock);
  try {
    render(<AccountPage fromPricing />);
    expect(await screen.findByText(notice)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toBeNull();
    expect(screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' })).toBeDisabled();
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/subscription/checkout');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('explicitly recovers old payment state without starting purchase, then re-enables checkout only after fresh account confirmation', async () => {
  vi.stubEnv('FEATURE_CHECKOUT_ENABLED', 'true');
  let awaiting = true;
  let finish!: (response: Response) => void;
  const recovery = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/auth/me'))
      return Response.json({ ...activeSubscriptionPayload(), awaitingFulfillment: awaiting });
    if (url === '/api/subscription/recovery') return recovery;
    return Response.json({ payments: [], entries: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    render(<AccountPage fromPricing />);
    const trigger = await screen.findByRole('button', { name: 'بررسی دوبارهٔ وضعیت' });
    const purchase = screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' });
    expect(purchase).toBeDisabled();
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/subscription/recovery');
    const user = userEvent.setup();
    await user.click(trigger);
    await user.click(trigger);
    expect(
      fetchMock.mock.calls.filter(([url]) => url === '/api/subscription/recovery'),
    ).toHaveLength(1);
    expect(purchase).toBeDisabled();
    awaiting = false;
    finish(Response.json({ ok: true, awaiting: false, released: 1, observed: 0, paidReview: 0 }));
    expect(await screen.findByText(/مانع خرید برطرف شده است/)).toBeVisible();
    expect(await screen.findByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' })).toBeEnabled();
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/subscription/checkout');
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it.each([
  [
    { ok: true, awaiting: true, paidReview: 1 },
    200,
    /درگاه حداقل یک پرداخت را انجام‌شده گزارش کرده/,
  ],
  [
    { ok: true, awaiting: true, released: 0 },
    200,
    /هنوز وضعیت قطعی بعضی پرداخت‌های قبلی مشخص نیست/,
  ],
  [{ ok: false, code: 'PAYMENT_STATUS_UNAVAILABLE' }, 503, /بررسی درگاه کامل نشد/],
] as const)(
  'keeps purchase blocked on unresolved recovery (%s)',
  async (result, status, notice) => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/me'))
        return Response.json({ ...activeSubscriptionPayload(), awaitingFulfillment: true });
      if (url === '/api/subscription/recovery') return Response.json(result, { status });
      return Response.json({ payments: [], entries: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      render(<AccountPage fromPricing />);
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: 'بررسی دوبارهٔ وضعیت' }));
      expect(await screen.findByText(notice)).toBeVisible();
      expect(screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' })).toBeDisabled();
      expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/subscription/checkout');
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
