import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConsentBanner from '@/components/ui/ConsentBanner';
import PrivacyPolicyPage from '@/components/features/monetization/PrivacyPolicyPage';
import {
  readAnalyticsConsent,
  writeAnalyticsConsent,
  ANALYTICS_CONSENT_KEY,
  ANALYTICS_CONSENT_EVENT,
} from '@/shared/consent/analyticsConsent';

const denied = {
  version: 'v2' as const,
  analytics_storage: false,
  ad_storage: false,
  ad_user_data: false,
  ad_personalization: false,
};
const allowed = { ...denied, analytics_storage: true };
const renderPage = () =>
  render(
    <>
      <ConsentBanner />
      <PrivacyPolicyPage />
    </>,
  );
const controls = () => within(screen.getByRole('region', { name: 'تنظیمات کوکی‌ها' }));
const accept = () =>
  fireEvent.click(controls().getByRole('button', { name: 'پذیرش تحلیل بازدید' }));
const reject = () =>
  fireEvent.click(controls().getByRole('button', { name: /لغو رضایت تحلیل|رد تحلیل بازدید/ }));
const fresh = () => screen.queryByRole('dialog', { name: 'cookie consent' });

describe('permanent analytics controls', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    writeAnalyticsConsent(denied);
    localStorage.clear();
  });
  it('distinguishes browser processing, optional analytics and advertising before either choice', () => {
    renderPage();
    expect(fresh()).toHaveTextContent('بسیاری از ابزارها در مرورگر شما اجرا می‌شوند');
    expect(fresh()).toHaveTextContent(/تحلیل اختیاری بازدید/);
    expect(fresh()).toHaveTextContent('رضایت تبلیغاتی داده نمی‌شود');
    expect(readAnalyticsConsent()).toBeNull();
  });
  it('starts unset, keeps advertising denied, honors the first choice, revokes after a return and allows re-consent', () => {
    const signal = vi.fn();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, signal);
    try {
      const first = renderPage();
      expect(fresh()).toBeVisible();
      expect(readAnalyticsConsent()).toBeNull();
      expect(controls().getByText(/تبلیغات.*غیرفعال/)).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'پذیرش همه کوکی‌ها' }));
      expect(readAnalyticsConsent()).toEqual(allowed);
      expect(fresh()).toBeNull();
      first.unmount();
      const returning = renderPage();
      expect(fresh()).toBeNull();
      reject();
      expect(readAnalyticsConsent()).toEqual(denied);
      expect(controls().getByRole('status')).toHaveTextContent(/غیرفعال/);
      returning.unmount();
      renderPage();
      expect(fresh()).toBeNull();
      accept();
      expect(readAnalyticsConsent()).toEqual(allowed);
      expect(signal.mock.calls.map(([e]) => e.detail)).toEqual([allowed, denied, allowed]);
    } finally {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, signal);
    }
  });

  it('resolves a first choice in the privacy page and reflects withdrawal or a storage reset from another tab', () => {
    renderPage();
    reject();
    expect(fresh()).toBeNull();
    accept();
    act(() => {
      localStorage.setItem(ANALYTICS_CONSENT_KEY, JSON.stringify(denied));
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: ANALYTICS_CONSENT_KEY,
          newValue: JSON.stringify(denied),
        }),
      );
    });
    expect(controls().getByRole('status')).toHaveTextContent(/غیرفعال/);
    act(() => {
      localStorage.clear();
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(fresh()).toBeVisible();
    expect(controls().getByRole('status')).toHaveTextContent(/انتخاب/);
  });

  it('retains a visible recovery after storage failure and never reports a false grant', () => {
    renderPage();
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    fireEvent.click(screen.getByRole('button', { name: 'پذیرش همه کوکی‌ها' }));
    expect(readAnalyticsConsent()).toBeNull();
    expect(screen.getAllByRole('alert').some((el) => el.textContent?.includes('ذخیره نشد'))).toBe(
      true,
    );
    write.mockRestore();
    accept();
    expect(readAnalyticsConsent()).toEqual(allowed);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fresh()).toBeNull();
  });

  it('never promotes stale stored ad grants or malformed analytics values', () => {
    const stale = { ...allowed, ad_storage: true, ad_user_data: true, ad_personalization: true };
    localStorage.setItem(ANALYTICS_CONSENT_KEY, JSON.stringify(stale));
    expect(readAnalyticsConsent()).toEqual(allowed);
    writeAnalyticsConsent(stale);
    expect(JSON.parse(localStorage.getItem(ANALYTICS_CONSENT_KEY) ?? 'null')).toEqual(allowed);
    localStorage.setItem(
      ANALYTICS_CONSENT_KEY,
      JSON.stringify({ ...stale, analytics_storage: 'true' }),
    );
    expect(readAnalyticsConsent()).toBeNull();
  });
});
