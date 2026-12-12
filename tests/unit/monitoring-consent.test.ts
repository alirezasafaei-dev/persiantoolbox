import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_CONSENT_KEY, writeAnalyticsConsent } from '@/shared/consent/analyticsConsent';

const ORIGINAL_ANALYTICS_ID = process.env['NEXT_PUBLIC_ANALYTICS_ID'];

function setAnalyticsConsent(granted: boolean) {
  writeAnalyticsConsent({
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
    analytics_storage: granted,
    version: 'v2',
  });
}

beforeEach(() => {
  vi.resetModules();
  process.env['NEXT_PUBLIC_ANALYTICS_ID'] = 'analytics-id';
});

afterEach(() => {
  if (typeof ORIGINAL_ANALYTICS_ID === 'string') {
    process.env['NEXT_PUBLIC_ANALYTICS_ID'] = ORIGINAL_ANALYTICS_ID;
  } else {
    delete process.env['NEXT_PUBLIC_ANALYTICS_ID'];
  }
  vi.unstubAllGlobals();
  vi.doUnmock('@/shared/consent/adsConsent');
  window.localStorage.removeItem('pt-consent');
});

describe('analytics consent gating', () => {
  it('discards queued events after revocation and renewal in another tab', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: undefined,
      configurable: true,
    });

    setAnalyticsConsent(true);
    const { analytics } = await import('@/lib/monitoring');
    analytics.trackEvent('tool_complete');
    const grant = window.localStorage.getItem(ANALYTICS_CONSENT_KEY) ?? '';
    window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, grant);
    window.dispatchEvent(
      new StorageEvent('storage', { key: ANALYTICS_CONSENT_KEY, newValue: null }),
    );
    window.dispatchEvent(
      new StorageEvent('storage', { key: ANALYTICS_CONSENT_KEY, newValue: grant }),
    );
    window.dispatchEvent(new Event('pagehide'));

    expect(fetchMock).not.toHaveBeenCalled();

    analytics.trackEvent('tool_start');
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not send analytics events when only advertising consent is granted', async () => {
    const sendBeacon = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: sendBeacon,
      configurable: true,
    });

    vi.doMock('@/shared/consent/adsConsent', () => ({
      getAdsConsent: () => ({
        contextualAds: true,
        targetedAds: false,
        updatedAt: null,
        version: 1,
      }),
    }));

    const { analytics } = await import('@/lib/monitoring');
    analytics.trackEvent('page_view');
    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends when analytics consent alone is granted and drops events after revocation', async () => {
    const sendBeacon = undefined;
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: sendBeacon,
      configurable: true,
    });

    vi.doMock('@/shared/consent/adsConsent', () => ({
      getAdsConsent: () => ({
        contextualAds: false,
        targetedAds: false,
        updatedAt: Date.now(),
        version: 1,
      }),
    }));

    setAnalyticsConsent(true);
    const { analytics } = await import('@/lib/monitoring');
    analytics.trackEvent('page_view');
    window.dispatchEvent(new Event('pagehide'));

    expect(fetchMock).toHaveBeenCalledOnce();
    const calls = fetchMock.mock.calls as unknown as Array<[unknown, RequestInit?]>;
    const requestInit = calls[0]?.[1];
    expect(requestInit).toBeTruthy();
    const payload = JSON.parse(String(requestInit?.body ?? '')) as {
      events: Array<{ metadata?: Record<string, unknown> }>;
    };
    expect(payload.events[0]?.metadata?.['consentGranted']).toBe(true);

    analytics.trackEvent('tool_complete');
    setAnalyticsConsent(false);
    setAnalyticsConsent(true);
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
