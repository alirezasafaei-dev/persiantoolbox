import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import ToolUsageIndicator from '@/components/ui/ToolUsageIndicator';
import AccountRoute from '@/app/account/page';
import { purchasePath, readPurchaseContext } from '@/lib/pricing/purchase';
import AccountPage from '@/components/features/monetization/AccountPage';
import PasswordRecoveryForm from '@/components/features/monetization/PasswordRecoveryForm';
import PricingContent from '@/components/features/pricing/PricingContent';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import SubscriptionPageClient from '@/components/features/subscription/SubscriptionPageClient';
import { mergePricingConfig } from '@/lib/pricing/pricingConfig';

vi.mock('@/components/ui/SiteShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/lib/server/transactional-sms', () => ({ phoneOtpEnabled: () => false }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  watchPurchaseTab: vi.fn(),
  useSubscriptionStatus: () => ({ isPremium: false }),
}));
vi.mock('@/shared/analytics/events', () => ({
  trackExportFunnel: vi.fn(),
  ANALYTICS_EVENTS: { CHECKOUT_START: 'checkout_start' },
}));
const pricing = mergePricingConfig({
  plans: {
    pro: { title: 'حرفه‌ای ویژه', price: 417000, yearlyPrice: 3700000 },
    basic: { price: 107000 },
  },
  topUps: {},
  updatedAt: null,
});
const free = {
  ok: true,
  planId: 'free',
  monthlyUsed: 0,
  monthlyLimit: 0,
  dailyLimit: 0,
  dailyUsed: 0,
  creditsRemaining: 0,
};
function fixture(loggedIn = true, config = pricing) {
  vi.stubEnv('FEATURE_CHECKOUT_ENABLED', 'true');
  const orders: unknown[] = [];
  const requests = vi.fn(async (input: string, init?: RequestInit) => {
    if (input.startsWith('/api/auth/me'))
      return loggedIn
        ? Response.json({
            ok: true,
            user: { id: 'fixture', email: 'buyer@example.invalid', createdAt: 1 },
            subscription: null,
            subscriptionState: 'verified',
            awaitingFulfillment: false,
          })
        : Response.json({ ok: false }, { status: 401 });
    if (input === '/api/pricing') return Response.json({ ok: true, pricing: config });
    if (input === '/api/credits/balance') return Response.json(free);
    if (input === '/api/subscription/checkout') {
      orders.push(JSON.parse(String(init?.body)));
      return Response.json(
        { ok: false, code: 'PRICE_QUOTE_CHANGED', errors: ['قیمت تغییر کرده است.'] },
        { status: 409 },
      );
    }
    return Response.json({ ok: true, payments: [], entries: [], sessions: [], days: [] });
  });
  vi.stubGlobal('fetch', requests);
  return { requests, orders };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
  localStorage.clear();
});

it('shows resolved plan titles, both prices, usage limits and an explicit free credit balance', async () => {
  fixture();
  render(
    <SubscriptionPageClient
      subscription={null}
      usage={{ used: 1, limit: 8, freeDailyLimit: 8, isPremium: false }}
      pricing={pricing}
    />,
  );
  const comparison = screen.getByRole('heading', { name: 'مقایسه پلن‌ها' }).parentElement;
  expect(comparison).toHaveTextContent('استاندارد');
  expect(comparison).toHaveTextContent('حرفه‌ای ویژه');
  expect(comparison).toHaveTextContent('۴۱۷٬۰۰۰');
  expect(comparison).toHaveTextContent('۳٬۷۰۰٬۰۰۰');
  expect(comparison).toHaveTextContent('۸ استفاده');
  expect(await screen.findByText('۰ از ۰ اعتبار')).toBeVisible();
});

it('keeps the approved annual quote through account review and recovers after a quote conflict', async () => {
  const { orders } = fixture();
  render(<AccountPage fromPricing yearlyPricing selectedPlanId="pro" />);
  expect(await screen.findByText('۰ از ۰ اعتبار')).toBeVisible();
  expect(await screen.findByRole('link', { name: 'ادامهٔ انتخاب پلن' })).toHaveAttribute(
    'href',
    '/pricing?billing=yearly&planId=pro',
  );
  const select = screen.getByRole('combobox', { name: /انتخاب پلن/ });
  await waitFor(() => expect(select).toHaveValue('pro'));
  expect(select).toHaveTextContent('حرفه‌ای ویژه');
  expect(select).toHaveTextContent('۳٬۷۰۰٬۰۰۰');
  expect(select).not.toHaveTextContent('بسته ۳ اعتباری');
  expect(orders).toHaveLength(0);
  const submit = screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' });
  await userEvent.setup().click(submit);
  expect(await screen.findByText('قیمت تغییر کرده است.')).toBeVisible();
  expect(orders).toEqual([
    { planId: 'pro', amountToman: 3700000, periodDays: 365, billingPeriod: 'yearly' },
  ]);
  expect(submit).not.toHaveTextContent('پردازش');
});

it('corrects malformed sign-in errors immediately and keeps only the explicit plan on the forgot link', async () => {
  const { requests } = fixture(false);
  render(<AccountPage fromPricing yearlyPricing selectedPlanId="pro" />);
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'ورود به حساب' });
  const form = document.querySelector('form');
  if (!form) throw new Error('Missing login form');
  const submit = within(form).getByRole('button', { name: 'ورود' });
  await user.click(submit);
  expect(await screen.findByText('ایمیل الزامی است')).toBeVisible();
  expect(screen.getByText('رمز عبور الزامی است')).toBeVisible();
  const email = within(form).getByRole('textbox');
  expect(email).toHaveFocus();
  await user.type(email, 'malformed');
  expect(screen.getByText('فرمت ایمیل صحیح نیست')).toBeVisible();
  expect(screen.queryByText('ایمیل الزامی است')).toBeNull();
  await user.type(email, '@example.invalid');
  expect(screen.queryByText('فرمت ایمیل صحیح نیست')).toBeNull();
  expect(requests.mock.calls.some(([url]) => url === '/api/auth/login')).toBe(false);
  expect(screen.getByRole('link', { name: /فراموش/ })).toHaveAttribute(
    'href',
    '/forgot-password?from=pricing&billing=yearly&planId=pro',
  );
});

it('allows only a known continuation on the forgot-password return path', async () => {
  history.replaceState(
    null,
    '',
    '/forgot-password?from=pricing&billing=yearly&planId=pro&redirect=https://example.invalid&amount=1',
  );
  render(<PasswordRecoveryForm />);
  await waitFor(() =>
    expect(document.querySelector('a[href^="/account"]')).toHaveAttribute(
      'href',
      '/account?from=pricing&billing=yearly&planId=pro',
    ),
  );
});

it('does not hide all plans when a pack is disabled, or lose the period on refresh', async () => {
  const config = mergePricingConfig({
    plans: { 'pack-3': { enabled: false } },
    topUps: {},
    updatedAt: null,
  });
  fixture(true, config);
  history.replaceState(null, '', '/pricing');
  render(<PricingContent initialPricing={config} />);
  await userEvent.setup().click(screen.getByRole('button', { name: /سالانه/ }));
  expect(location.search).toContain('billing=yearly');
  expect(screen.getByRole('heading', { name: 'استاندارد' })).toBeVisible();
  expect(screen.queryByText(/۴۹٬۰۰۰/)).toBeNull();
});

it('returns focus to an upgrade trigger after a pointer click that did not focus it', async () => {
  fixture();
  localStorage.setItem(
    'pt_usage',
    JSON.stringify({ sample: { count: 10, date: new Date().toISOString().slice(0, 10) } }),
  );
  render(<ToolUsageIndicator toolId="sample" />);
  const trigger = screen.getByRole('button', { name: /گزینه‌های ارتقا/ });
  expect(trigger).not.toHaveFocus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'ارتقای حساب' });
  const close = within(dialog).getByRole('button', { name: 'بستن' });
  expect(close).toHaveFocus();
  await userEvent.setup().click(close);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(trigger).toHaveFocus();
});

it('announces the export dialog and submits exactly the configured price and duration', async () => {
  const { orders } = fixture();
  render(<UpgradeModal product="business" onClose={vi.fn()} />);
  const modal = await screen.findByRole('dialog', { name: 'خروجی حرفه‌ای' });
  expect(modal).toHaveAttribute('aria-modal', 'true');
  const button = await within(modal).findByRole('button', { name: /۱۰۷٬۰۰۰/ });
  await userEvent.setup().click(button);
  await waitFor(() =>
    expect(orders).toEqual([
      { planId: 'basic', billingPeriod: 'monthly', periodDays: 30, amountToman: 107000 },
    ]),
  );
  expect(await within(modal).findByRole('alert')).toHaveTextContent('قیمت تغییر کرده است.');
});

it('updates a stale quote without leaving the document or creating a second order', async () => {
  const { requests, orders } = fixture();
  render(<UpgradeModal product="business" onClose={vi.fn()} />);
  const modal = await screen.findByRole('dialog');
  const user = userEvent.setup();
  await user.click(await within(modal).findByRole('button', { name: /۱۰۷٬۰۰۰/ }));
  requests.mockResolvedValueOnce(
    Response.json({
      ok: true,
      pricing: mergePricingConfig({
        plans: { basic: { price: 113000 } },
        topUps: {},
        updatedAt: null,
      }),
    }),
  );
  await user.click(await within(modal).findByRole('button', { name: 'به‌روزرسانی قیمت‌ها' }));
  expect(await within(modal).findByRole('button', { name: /۱۱۳٬۰۰۰/ })).toBeEnabled();
  expect(within(modal).queryByRole('alert')).toBeNull();
  expect(orders).toHaveLength(1);
});

it('keeps the document open when following an uncertain order', async () => {
  const { requests } = fixture();
  render(<UpgradeModal product="business" onClose={vi.fn()} />);
  const modal = await screen.findByRole('dialog');
  const plan = await within(modal).findByRole('button', { name: /۱۰۷٬۰۰۰/ });
  requests.mockResolvedValueOnce(
    Response.json({ ok: true, subscriptionState: 'verified', awaitingFulfillment: true }),
  );
  await userEvent.setup().click(plan);
  const link = await within(modal).findByRole('link', { name: /پیگیری پرداخت/ });
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  expect(link).toHaveAttribute('href', '/account');
});

it('does not present a guest signup offer when the gift lookup fails', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ok: false }, { status: 503 })),
  );
  render(<PricingContent initialPricing={pricing} />);
  await screen.findByText(/بررسی وضعیت هدیه ممکن نیست/);
  expect(screen.queryByRole('heading', { name: 'هدیه ثبت‌نام' })).toBeNull();
});

it('submits the monthly quote from the legacy premium entry point and lists credits, not clean file counts', async () => {
  const { orders } = fixture();
  const Premium = (await import('@/app/(tools)/premium/PremiumPageClient')).default;
  render(<Premium plans={pricing.plans.filter((p) => p.id === 'basic')} />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'خرید اشتراک' }));
  await waitFor(() =>
    expect(orders).toEqual([
      { planId: 'basic', billingPeriod: 'monthly', amountToman: 107000, periodDays: 30 },
    ]),
  );
  expect(document.body).toHaveTextContent('۱۰ اعتبار');
  expect(document.body).not.toHaveTextContent('خروجی تمیز در ماه');
});

it('routes premium payment questions to history and support without promising an outcome', async () => {
  const { orders } = fixture();
  const Premium = (await import('@/app/(tools)/premium/PremiumPageClient')).default;
  render(<Premium plans={pricing.plans} />);
  expect(document.body).not.toHaveTextContent(/لغو در هر زمان|ضمانت بازگشت وجه|پشتیبانی ۲۴\/۷/);
  expect(document.body).toHaveTextContent('درخواست بازگشت وجه');
  expect(screen.getByRole('link', { name: 'تاریخچهٔ پرداخت‌ها' })).toHaveAttribute(
    'href',
    '/account#payment-history',
  );
  expect(screen.getByRole('link', { name: 'پشتیبانی' })).toHaveAttribute('href', '/support');
  expect(orders).toEqual([]);
});

it('presents the signed-in credit source and expiry before buying again', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/trial')
        return Response.json({ ok: true, status: 'unavailable', remainingDays: 0 });
      if (url === '/api/credits/balance')
        return Response.json({
          ok: true,
          planId: 'pack-3',
          expiresAt: Date.now() + 86400_000,
          creditsRemaining: 2,
          monthlyLimit: 3,
          monthlyUsed: 1,
          dailyLimit: 3,
          dailyUsed: 1,
        });
      throw new Error('Unexpected request');
    }),
  );
  render(<PricingContent initialPricing={pricing} />);
  const panel = await screen.findByRole('region', { name: 'اعتبار خروجی' });
  expect(await within(panel).findByText('۲ از ۳ اعتبار')).toBeVisible();
  expect(panel).toHaveTextContent('بسته ۳ اعتباری');
  expect(panel).toHaveTextContent('انقضا');
  expect(
    panel.compareDocumentPosition(screen.getByRole('heading', { name: 'خرید تکی' })) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

it.each([
  { from: 'pricing', planId: ['pro', 'basic'], billing: 'monthly' },
  { from: 'pricing', planId: 'pro', billing: ['monthly', 'yearly'] },
  { from: 'pricing', planId: 'unavailable', billing: 'monthly' },
])(
  'requires explicit selection after ambiguous plan parameters and recovery (%o)',
  async (params) => {
    fixture();
    const view = render(await AccountRoute({ searchParams: Promise.resolve(params) }));
    const select = await screen.findByRole('combobox', { name: /انتخاب پلن/ });
    await screen.findByText('۰ از ۰ اعتبار');
    expect(select).toHaveValue('');
    expect(screen.getByRole('button', { name: 'پرداخت و فعال‌سازی' })).toBeDisabled();
    view.unmount();
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      for (const entry of [value].flat()) {
        query.append(key, entry);
      }
    }
    const forgot = purchasePath('/forgot-password', readPurchaseContext(query));
    const restored = readPurchaseContext(new URL(forgot, 'https://example.invalid').searchParams);
    expect(restored.reviewRequired).toBe(true);
    expect(restored.selectedPlanId).toBeUndefined();
  },
);

it('does not silently replace an ambiguous or unavailable annual plan with another purchase', async () => {
  const { orders } = fixture();
  render(<AccountPage fromPricing yearlyPricing />);
  const submit = await screen.findByRole('button', { name: 'پرداخت و فعال‌سازی' });
  await screen.findByText('۰ از ۰ اعتبار');
  expect(submit).toBeDisabled();
  expect(screen.getByRole('combobox', { name: /انتخاب پلن/ })).toHaveValue('');
  await userEvent
    .setup()
    .selectOptions(screen.getByRole('combobox', { name: /انتخاب پلن/ }), 'standard');
  expect(submit).toBeEnabled();
  expect(orders).toHaveLength(0);
});
