'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { purchasePath, purchasePlans, type PurchaseContext } from '@/lib/pricing/purchase';
import { rememberReturn } from '@/lib/pricing/purchase-return';
import { usePricingConfig } from '@/shared/hooks/usePricingConfig';
import { usePlanCheckout } from '@/shared/hooks/usePlanCheckout';
import Link from 'next/link';
import { AsyncState } from '@/components/ui';
import { type PlanId } from '@/lib/subscriptionPlans';
import UserBadges from '@/components/ui/UserBadges';
import { getUsageSnapshot } from '@/shared/analytics/localUsage';
import { usePushNotifications } from '@/shared/hooks/usePushNotifications';
import PremiumFeatureHighlights from '@/components/features/monetization/PremiumFeatureHighlights';
import ChangePasswordSection from './ChangePasswordSection';
import EmailIdentitySection from './EmailIdentitySection';
import SessionsSection from './SessionsSection';
import PhoneOtpSection from './PhoneOtpSection';
import AuthForms from './AuthForms';
import ProfileHeader from './ProfileHeader';
import QuickAccessGrid from './QuickAccessGrid';
import StatsCards from './StatsCards';
import RecentActivities from './RecentActivities';
import SubscriptionSection from './SubscriptionSection';
import PaymentHistoryTable from './PaymentHistoryTable';
import TopToolsSection from './TopToolsSection';
import ActivityTimelineSection from './ActivityTimelineSection';
import NotificationSettings from './NotificationSettings';
import WorkHistorySection from './WorkHistorySection';
import {
  type UserInfo,
  type SubscriptionInfo,
  type HistoryEntry,
  type PaymentEntry,
  type NotificationPrefs,
  type UsageData,
  buildActivityTimeline,
  validateEmail,
  validatePassword,
  getPasswordStrength,
  loadNotificationPrefs,
  saveNotificationPrefs,
  getToolDisplayName,
} from './account-utils';

type AuthTab = 'login' | 'register';

export default function AccountPage({
  phoneEnabled = false,
  ...context
}: PurchaseContext & { phoneEnabled?: boolean }) {
  const { fromPricing, yearlyPricing, selectedPlanId, destination } = context;
  const { pricing, loading: pricesLoading, error: priceError } = usePricingConfig();
  const resolved = pricesLoading || priceError ? null : pricing;
  const checkout = usePlanCheckout();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [subscriptionVerified, setSubscriptionVerified] = useState(false);
  const [awaitingFulfillment, setAwaitingFulfillment] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountLoadError, setAccountLoadError] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'error'
  >('idle');
  const [accountRecoveryNotice, setAccountRecoveryNotice] = useState<string | null>(null);
  const accountRecoveryPendingRef = useRef(false);
  const [historyRecoveryNotice, setHistoryRecoveryNotice] = useState<string | null>(null);
  const historyRecoveryPendingRef = useRef(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [planId, setPlanId] = useState<PlanId | ''>(
    selectedPlanId ?? (yearlyPricing === true || context.reviewRequired === true ? '' : 'basic'),
  );
  const period = yearlyPricing ? 'yearly' : 'monthly';
  const plans = resolved ? purchasePlans(resolved, period) : [];
  const selected = plans.find((plan) => plan.id === planId);
  const selection =
    fromPricing &&
    planId &&
    (selectedPlanId !== undefined || yearlyPricing === true || planId !== 'basic')
      ? { ...context, selectedPlanId: planId }
      : context;
  const [historyTool, setHistoryTool] = useState('pdf-merge');
  const [historyInput, setHistoryInput] = useState('3 فایل PDF');
  const [historyOutput, setHistoryOutput] = useState('merge.pdf');
  const [usageSnapshot, setUsageSnapshot] = useState<UsageData>({
    lastUpdated: 0,
    totalViews: 0,
    paths: {},
  });
  const [paymentHistory, setPaymentHistory] = useState<PaymentEntry[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(true);
  const [paymentHistoryError, setPaymentHistoryError] = useState(false);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentHasMore, setPaymentHasMore] = useState(false);
  const [paymentHistoryOwner, setPaymentHistoryOwner] = useState<string | null>(null);
  const paymentOwner = useRef<string | null>(null);
  const paymentRequest = useRef(0);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    emailNotifications: true,
    historyReminders: true,
    pushNotifications: false,
  });

  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    subscribe: subscribePush,
    unsubscribe: unsubscribePush,
    isLoading: pushLoading,
  } = usePushNotifications();

  useEffect(() => {
    setUsageSnapshot(getUsageSnapshot());
    setNotifPrefs(loadNotificationPrefs());
  }, []);

  useEffect(() => {
    setNotifPrefs((prev) => ({
      ...prev,
      pushNotifications: pushSubscribed,
    }));
  }, [pushSubscribed]);

  useEffect(() => {
    setNotifPrefs((prev) => ({
      ...prev,
      pushNotifications: pushSubscribed,
    }));
  }, [pushSubscribed]);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setSubscriptionVerified(false);
    setAccountLoadError(false);
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 8000);
    try {
      const response = await fetch('/api/auth/me?include=subscription', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status !== 401) {
          setAccountLoadError(true);
          setAccountRecoveryNotice(null);
          return;
        }
        setUser(null);
        setSubscription(null);
        setSubscriptionVerified(false);
        setHistory([]);
        setHistoryStatus('idle');
        setAccountRecoveryNotice(null);
        accountRecoveryPendingRef.current = false;
        return;
      }
      const data = (await response.json()) as {
        user: UserInfo;
        subscription?: SubscriptionInfo | null;
        subscriptionState?: 'verified' | 'unavailable';
        awaitingFulfillment?: boolean;
      };
      setUser(data.user);
      setSubscription(data.subscription ?? null);
      setSubscriptionVerified(
        data.subscriptionState === 'verified' && typeof data.awaitingFulfillment === 'boolean',
      );
      setAwaitingFulfillment(data.awaitingFulfillment === true);
      if (accountRecoveryPendingRef.current) {
        setAccountRecoveryNotice('ارتباط مجدد برقرار شد و اطلاعات حساب بازیابی شد.');
        accountRecoveryPendingRef.current = false;
      } else {
        setAccountRecoveryNotice(null);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && !timedOut) {
        return;
      }
      setAccountLoadError(true);
      setAccountRecoveryNotice(null);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!subscription) {
      setHistory([]);
      setHistoryStatus('idle');
      setHistoryRecoveryNotice(null);
      historyRecoveryPendingRef.current = false;
      return;
    }
    setHistoryStatus('loading');
    setHistoryRecoveryNotice(null);
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 8000);
    try {
      const response = await fetch('/api/history', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        setHistory([]);
        setHistoryStatus('error');
        setHistoryRecoveryNotice(null);
        return;
      }
      const data = (await response.json()) as { entries: HistoryEntry[] };
      const entries = data.entries ?? [];
      setHistory(entries);
      setHistoryStatus(entries.length > 0 ? 'ready' : 'empty');
      if (historyRecoveryPendingRef.current) {
        setHistoryRecoveryNotice('ارتباط مجدد برقرار شد و تاریخچه بازیابی شد.');
        historyRecoveryPendingRef.current = false;
      } else {
        setHistoryRecoveryNotice(null);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && !timedOut) {
        return;
      }
      setHistory([]);
      setHistoryStatus('error');
      setHistoryRecoveryNotice(null);
      return;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, [subscription]);

  const loadPaymentHistory = useCallback(async (page = 1) => {
    const owner = paymentOwner.current;
    if (!owner) {
      return;
    }
    const requestId = ++paymentRequest.current;
    const isCurrent = () => paymentOwner.current === owner && paymentRequest.current === requestId;
    setPaymentHistoryOwner(owner);
    setPaymentPage(page);
    setPaymentHistoryLoading(true);
    setPaymentHistoryError(false);
    setPaymentHistory([]);
    setPaymentHasMore(false);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`/api/payments/history?page=${page}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error('Payment history unavailable');
      }
      const data = (await response.json()) as {
        ok?: boolean;
        payments?: PaymentEntry[];
        page?: number;
        hasMore?: boolean;
      };
      if (
        data.ok !== true ||
        !Array.isArray(data.payments) ||
        data.page !== page ||
        typeof data.hasMore !== 'boolean' ||
        !data.payments.every(
          (payment) =>
            payment &&
            typeof payment.id === 'string' &&
            typeof payment.status === 'string' &&
            typeof payment.method === 'string' &&
            Number.isFinite(payment.amount) &&
            Number.isFinite(payment.createdAt),
        )
      ) {
        throw new Error('Invalid payment history');
      }
      if (!isCurrent()) {
        return;
      }
      setPaymentHistory(data.payments);
      setPaymentHasMore(data.hasMore);
    } catch {
      if (isCurrent()) {
        setPaymentHistoryError(true);
      }
    } finally {
      window.clearTimeout(timeout);
      if (isCurrent()) {
        setPaymentHistoryLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    paymentOwner.current = user?.id ?? null;
    if (user?.id) {
      void loadPaymentHistory();
    }
    return () => {
      paymentOwner.current = null;
    };
  }, [user?.id, loadPaymentHistory]);

  const markTouched = (field: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
  };

  const emailError = validateEmail(loginEmail);
  const loginErrors = {
    ...(emailError ? { email: emailError } : {}),
    ...(!loginPassword ? { password: 'رمز عبور الزامی است' } : {}),
  };
  const registrationEmailError = validateEmail(registerEmail);
  const registrationPasswordError = validatePassword(registerPassword);
  const confirmationError = !registerConfirmPassword
    ? 'تکرار رمز عبور الزامی است'
    : registerPassword !== registerConfirmPassword
      ? 'رمز عبور و تکرار آن مطابقت ندارند'
      : null;
  const registerErrors = {
    ...(registrationEmailError ? { email: registrationEmailError } : {}),
    ...(registrationPasswordError ? { password: registrationPasswordError } : {}),
    ...(confirmationError ? { confirmPassword: confirmationError } : {}),
  };

  const handleRegister = async () => {
    setAuthError(null);
    setRegisterSuccess(false);
    setTouchedFields((prev) => ({
      ...prev,
      registerEmail: true,
      registerPassword: true,
      registerConfirmPassword: true,
    }));
    if (Object.keys(registerErrors).length || registerLoading) {
      return;
    }
    setRegisterLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: registerEmail, password: registerPassword }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; errors?: string[] };
      if (!response.ok || data.ok === false) {
        const apiErrors = data.errors ?? [];
        if (apiErrors.length > 0) {
          setAuthError(apiErrors[0] ?? 'ثبت‌نام ناموفق بود.');
        } else {
          setAuthError('ثبت‌نام ناموفق بود. لطفاً ایمیل یا رمز را بررسی کنید.');
        }
        return;
      }
      setRegisterSuccess(true);
      setRegisterEmail('');
      setRegisterPassword('');
      setRegisterConfirmPassword('');
      rememberReturn('verify', context);
      setTouchedFields({});
    } catch {
      setAuthError('خطا در ارتباط با سرور.');
    } finally {
      setRegisterLoading(false);
    }
  };

  const handleLogin = async () => {
    setAuthError(null);
    setTouchedFields((prev) => ({ ...prev, loginEmail: true, loginPassword: true }));
    if (Object.keys(loginErrors).length || loginLoading) {
      return;
    }
    setLoginLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; errors?: string[] };
      if (!response.ok || data.ok === false) {
        const apiErrors = data.errors ?? [];
        if (apiErrors.length > 0) {
          setAuthError(apiErrors[0] ?? 'ورود ناموفق بود.');
        } else {
          setAuthError('ورود ناموفق بود. لطفاً اطلاعات را بررسی کنید.');
        }
        return;
      }
      await loadAccount();
    } catch {
      setAuthError('خطا در ارتباط با سرور.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout errors
    }
    setUser(null);
    setSubscription(null);
    setSubscriptionVerified(false);
    paymentOwner.current = null;
    paymentRequest.current++;
    setPaymentHistory([]);
    setPaymentHistoryOwner(null);
    setHistory([]);
  };

  const [paymentRecoveryLoading, setPaymentRecoveryLoading] = useState(false);
  const [paymentRecoveryNotice, setPaymentRecoveryNotice] = useState<string | null>(null);
  const paymentRecoveryPending = useRef(false);
  const recoveryOwner = useRef<string | null>(null);
  useEffect(() => {
    recoveryOwner.current = user?.id ?? null;
    setPaymentRecoveryNotice(null);
  }, [user?.id]);

  const handlePaymentRecovery = async () => {
    const owner = recoveryOwner.current;
    if (!owner || paymentRecoveryPending.current || !subscriptionVerified || !awaitingFulfillment) {
      return;
    }
    paymentRecoveryPending.current = true;
    setPaymentRecoveryLoading(true);
    setPaymentRecoveryNotice(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch('/api/subscription/recovery', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      });
      const result = (await response.json()) as {
        ok?: boolean;
        code?: string;
        awaiting?: boolean;
        released?: number;
        observed?: number;
        paidReview?: number;
      };
      if (recoveryOwner.current !== owner) {
        return;
      }
      if (!response.ok || !result.ok || typeof result.awaiting !== 'boolean') {
        let message = 'بررسی درگاه کامل نشد. دوباره پرداخت نکنید و بعداً وضعیت را بررسی کنید.';
        if (result.code === 'RECOVERY_IN_PROGRESS') {
          message = 'بررسی دیگری در حال انجام است. کمی بعد دوباره بررسی کنید؛ دوباره پرداخت نکنید.';
        } else if (result.code === 'RATE_LIMITED') {
          message =
            'تعداد بررسی‌ها بیش از حد مجاز است. یک دقیقه دیگر دوباره امتحان کنید؛ دوباره پرداخت نکنید.';
        }
        setPaymentRecoveryNotice(message);
        return;
      }
      if (!result.awaiting) {
        setPaymentRecoveryNotice(
          'وضعیت پرداخت‌های قبلی بررسی شد و مانع خرید برطرف شده است. برای خرید جدید باید جداگانه اقدام کنید.',
        );
      } else if ((result.paidReview ?? 0) > 0) {
        setPaymentRecoveryNotice(
          'درگاه حداقل یک پرداخت را انجام‌شده گزارش کرده است. وضعیت همان رسید و تحویل اشتراک را در تاریخچه پرداخت یا از پشتیبانی بررسی کنید. دوباره پرداخت نکنید.',
        );
      } else if ((result.observed ?? 0) > 0) {
        setPaymentRecoveryNotice(
          'زمان اعتبار یکی از نشست‌های قدیمی از درگاه بررسی شد. برای اطمینان از نتیجه قطعی ۳۰ دقیقه دیگر دوباره بررسی کنید. دوباره پرداخت نکنید.',
        );
      } else if ((result.released ?? 0) > 0) {
        setPaymentRecoveryNotice(
          'بعضی نشست‌های منقضی و ناموفق تأیید شدند، اما هنوز پرداخت دیگری نیاز به بررسی دارد. دوباره پرداخت نکنید.',
        );
      } else {
        setPaymentRecoveryNotice(
          'هنوز وضعیت قطعی بعضی پرداخت‌های قبلی مشخص نیست. از تاریخچه پرداخت یا پشتیبانی پیگیری کنید. دوباره پرداخت نکنید.',
        );
      }
      await Promise.all([loadPaymentHistory(), loadAccount()]);
    } catch {
      if (recoveryOwner.current !== owner) {
        return;
      }
      setPaymentRecoveryNotice(
        'ارتباط با درگاه یا سرور کامل نشد. دوباره پرداخت نکنید؛ بعداً وضعیت را بررسی کنید.',
      );
    } finally {
      window.clearTimeout(timeout);
      paymentRecoveryPending.current = false;
      setPaymentRecoveryLoading(false);
    }
  };

  const handleCheckout = async () => {
    if (
      !selected ||
      !subscriptionVerified ||
      awaitingFulfillment ||
      paymentRecoveryPending.current
    ) {
      return;
    }
    await checkout.handleCheckout(selected, period);
  };

  const handleHistorySample = async () => {
    try {
      await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: historyTool,
          inputSummary: historyInput,
          outputSummary: historyOutput,
        }),
      });
      await loadHistory();
    } catch {
      // History error handled by UI state
    }
  };

  const handleHistoryClear = async () => {
    try {
      await fetch('/api/history', { method: 'DELETE' });
    } catch {
      // Clear error handled by UI state
    }
    setHistory([]);
  };

  const toggleNotifPref = async (key: keyof NotificationPrefs) => {
    if (key === 'pushNotifications') {
      if (pushSubscribed) {
        const success = await unsubscribePush();
        if (success) {
          setNotifPrefs((prev) => ({ ...prev, pushNotifications: false }));
        }
      } else {
        const success = await subscribePush();
        if (success) {
          setNotifPrefs((prev) => ({ ...prev, pushNotifications: true }));
        }
      }
      return;
    }

    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    saveNotificationPrefs(updated);
  };

  const uniqueToolsUsed = useMemo(() => {
    const toolSet = new Set<string>();
    for (const entry of history) {
      toolSet.add(entry.tool);
    }
    for (const path of Object.keys(usageSnapshot.paths ?? {})) {
      toolSet.add(path);
    }
    return toolSet.size;
  }, [history, usageSnapshot]);

  const topTools = useMemo(() => {
    const paths = usageSnapshot.paths ?? ({} as Record<string, number>);
    return Object.entries(paths)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([path, count]) => ({
        path,
        name: getToolDisplayName(path),
        count,
      }));
  }, [usageSnapshot]);

  const activityTimeline = useMemo(
    () => buildActivityTimeline(history, usageSnapshot),
    [history, usageSnapshot],
  );

  const passwordStrength = getPasswordStrength(registerPassword);
  const showPasswordStrength = registerPassword.length > 0;

  const recentActivities = useMemo(() => {
    const items: { tool: string; path: string; name: string; timestamp: number }[] = [];
    for (const entry of history.slice(0, 5)) {
      const toolPath = entry.tool.startsWith('/') ? entry.tool : `/${entry.tool}`;
      items.push({
        tool: entry.tool,
        path: toolPath,
        name: getToolDisplayName(entry.tool),
        timestamp: entry.createdAt,
      });
    }
    if (items.length < 5) {
      const seen = new Set(items.map((i) => i.tool));
      for (const [path] of Object.entries(
        usageSnapshot.paths ?? ({} as Record<string, number>),
      ).sort(([, a], [, b]) => b - a)) {
        if (items.length >= 5) {
          break;
        }
        const name = getToolDisplayName(path);
        if (!seen.has(path)) {
          items.push({ tool: path, path, name, timestamp: usageSnapshot.lastUpdated });
          seen.add(path);
        }
      }
    }
    return items;
  }, [history, usageSnapshot]);

  const handleHistoryRetry = useCallback(async () => {
    historyRecoveryPendingRef.current = true;
    await loadHistory();
  }, [loadHistory]);

  if (loading) {
    return (
      <AsyncState
        variant="loading"
        title="در حال بارگذاری حساب"
        description="در حال دریافت اطلاعات حساب کاربری شما هستیم."
      />
    );
  }

  if (accountLoadError) {
    return (
      <AsyncState
        variant="error"
        title="خطا در بارگذاری حساب"
        description="بارگذاری اطلاعات حساب با خطا مواجه شد."
        action={{
          label: 'تلاش مجدد',
          onClick: () => {
            accountRecoveryPendingRef.current = true;
            void loadAccount();
          },
        }}
      />
    );
  }

  if (!user) {
    return (
      <>
        {fromPricing && selectedPlanId && selected ? (
          <p className="mx-auto max-w-lg px-4 py-3 text-center text-sm text-(--text-secondary)">
            انتخاب شما • {selected.title}، {yearlyPricing ? 'سالانه' : '۳۰ روزه'}،{' '}
            {selected.price.toLocaleString('fa-IR')} تومان. پس از ورود، پیش از پرداخت طرح را بررسی
            کنید.
          </p>
        ) : null}
        <AuthForms
          forgotHref={purchasePath('/forgot-password', context)}
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setAuthError(null);
            setActiveTab(tab);
          }}
          authError={authError}
          loginEmail={loginEmail}
          setLoginEmail={(value) => {
            setAuthError(null);
            setLoginEmail(value);
          }}
          loginPassword={loginPassword}
          setLoginPassword={(value) => {
            setAuthError(null);
            setLoginPassword(value);
          }}
          showLoginPassword={showLoginPassword}
          setShowLoginPassword={setShowLoginPassword}
          loginErrors={loginErrors}
          touchedFields={touchedFields}
          registerEmail={registerEmail}
          setRegisterEmail={(value) => {
            setAuthError(null);
            setRegisterEmail(value);
          }}
          registerPassword={registerPassword}
          setRegisterPassword={(value) => {
            setAuthError(null);
            setRegisterPassword(value);
          }}
          registerConfirmPassword={registerConfirmPassword}
          setRegisterConfirmPassword={(value) => {
            setAuthError(null);
            setRegisterConfirmPassword(value);
          }}
          showRegisterPassword={showRegisterPassword}
          setShowRegisterPassword={setShowRegisterPassword}
          showConfirmPassword={showConfirmPassword}
          setShowConfirmPassword={setShowConfirmPassword}
          registerErrors={registerErrors}
          registerSuccess={registerSuccess}
          passwordStrength={passwordStrength}
          showPasswordStrength={showPasswordStrength}
          handleLogin={handleLogin}
          handleRegister={handleRegister}
          markTouched={markTouched}
          loginLoading={loginLoading}
          registerLoading={registerLoading}
        />
        {phoneEnabled && activeTab === 'login' ? (
          <div className="mx-auto max-w-lg px-4 py-6">
            <PhoneOtpSection onComplete={() => void loadAccount()} />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="space-y-10">
      <ProfileHeader
        pricing={resolved}
        user={user}
        subscription={subscription}
        uniqueToolsUsed={uniqueToolsUsed}
        accountRecoveryNotice={accountRecoveryNotice}
        handleLogout={handleLogout}
      />

      {destination ? (
        <Link className="text-primary underline" href={destination}>
          {destination === '/subscription' ? 'ادامه به مدیریت اشتراک' : 'ادامه به اشتراک ویژه'}
        </Link>
      ) : null}
      {fromPricing && subscriptionVerified && !awaitingFulfillment ? (
        <Link
          href={purchasePath('/pricing', selection)}
          className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-(--text-inverted)"
        >
          ادامهٔ انتخاب پلن
        </Link>
      ) : null}

      <QuickAccessGrid userRole={user.role} />

      <StatsCards
        uniqueToolsUsed={uniqueToolsUsed}
        usageSnapshot={usageSnapshot}
        subscription={subscription}
        history={history}
      />

      <RecentActivities recentActivities={recentActivities} />

      <UserBadges />

      <SubscriptionSection
        subscription={subscription}
        subscriptionVerified={subscriptionVerified}
        awaitingFulfillment={awaitingFulfillment}
        onRetrySubscription={() => void loadAccount()}
        onRecoverPayments={() => void handlePaymentRecovery()}
        recoveryLoading={paymentRecoveryLoading}
        recoveryNotice={paymentRecoveryNotice}
        planId={planId}
        setPlanId={(id) => {
          setPlanId(id);
          if (fromPricing) {
            window.history.replaceState(
              null,
              '',
              purchasePath('/account', { ...context, selectedPlanId: id }),
            );
          }
        }}
        pricing={resolved}
        priceError={priceError}
        period={period}
        plans={plans}
        notice={checkout.notice}
        checkoutBlocked={
          checkout.blocked || !selected || (!!yearlyPricing && !checkout.annualActive)
        }
        handleCheckout={handleCheckout}
        checkoutLoading={checkout.loading !== null}
      />

      <PaymentHistoryTable
        key={user.id}
        paymentHistory={paymentHistoryOwner === user.id ? paymentHistory : []}
        paymentHistoryLoading={paymentHistoryOwner !== user.id || paymentHistoryLoading}
        paymentHistoryError={paymentHistoryOwner === user.id && paymentHistoryError}
        paymentPage={paymentPage}
        paymentHasMore={paymentHasMore}
        onPageChange={loadPaymentHistory}
        onPaymentRefresh={async () => {
          await Promise.all([loadPaymentHistory(), loadAccount()]);
        }}
      />

      <section>
        <h3 className="text-lg font-bold text-(--text-primary) mb-3">امکانات پریمیوم</h3>
        <PremiumFeatureHighlights />
      </section>

      <TopToolsSection topTools={topTools} />

      <ActivityTimelineSection activityTimeline={activityTimeline} />

      {phoneEnabled ? (
        <PhoneOtpSection
          attach
          onComplete={() => {
            void loadAccount();
          }}
        />
      ) : null}
      <EmailIdentitySection currentEmail={user.email} />
      <ChangePasswordSection />
      <SessionsSection />

      <NotificationSettings
        notifPrefs={notifPrefs}
        toggleNotifPref={toggleNotifPref}
        pushSupported={pushSupported}
        pushLoading={pushLoading}
      />

      <WorkHistorySection
        subscription={subscription}
        historyStatus={historyStatus}
        history={history}
        historyRecoveryNotice={historyRecoveryNotice}
        historyTool={historyTool}
        setHistoryTool={setHistoryTool}
        historyInput={historyInput}
        setHistoryInput={setHistoryInput}
        historyOutput={historyOutput}
        setHistoryOutput={setHistoryOutput}
        handleHistorySample={handleHistorySample}
        handleHistoryClear={handleHistoryClear}
        loadHistory={handleHistoryRetry}
      />
    </div>
  );
}
