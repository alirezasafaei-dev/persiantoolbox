import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AnalyticsConsent from '@/shared/consent/analyticsConsent';

const ORIGINAL_ANALYTICS_ID = process.env['NEXT_PUBLIC_ANALYTICS_ID'];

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
  vi.doUnmock('@/shared/consent/analyticsConsent');
});

describe('analytics consent gating', () => {
  it('does not send events without consent', async () => {
    const sendBeacon = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: sendBeacon,
      configurable: true,
    });

    vi.doMock('@/shared/consent/analyticsConsent', async (importOriginal) => ({
      ...(await importOriginal<typeof AnalyticsConsent>()),
      readAnalyticsConsent: () => ({
        analytics_storage: false,
        version: 'v2',
      }),
    }));

    const { analytics } = await import('@/lib/monitoring');
    analytics.trackEvent('page_view');
    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends events when consent is granted', async () => {
    const sendBeacon = undefined;
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: sendBeacon,
      configurable: true,
    });

    vi.doMock('@/shared/consent/analyticsConsent', async (importOriginal) => ({
      ...(await importOriginal<typeof AnalyticsConsent>()),
      readAnalyticsConsent: () => ({
        analytics_storage: true,
        version: 'v2',
      }),
    }));

    const { analytics } = await import('@/lib/monitoring');
    analytics.trackEvent('page_view', { consentGranted: false, consentVersion: 'invalid' });
    window.dispatchEvent(new Event('pagehide'));

    expect(fetchMock).toHaveBeenCalledOnce();
    const calls = fetchMock.mock.calls as unknown as Array<[unknown, RequestInit?]>;
    const requestInit = calls[0]?.[1];
    expect(requestInit).toBeTruthy();
    const payload = JSON.parse(String(requestInit?.body ?? '')) as {
      events: Array<{ metadata?: Record<string, unknown> }>;
    };
    expect(payload.events[0]?.metadata?.['consentGranted']).toBe(true);
    expect(payload.events[0]?.metadata?.['consentVersion']).toBe('v2');
  });

  it.each(['same tab', 'another tab'])(
    'drops queued events on withdrawal in %s even if re-granted',
    async (source) => {
      let allowed = true;
      vi.doMock('@/shared/consent/analyticsConsent', async (importOriginal) => ({
        ...(await importOriginal<typeof AnalyticsConsent>()),
        readAnalyticsConsent: () => ({ analytics_storage: allowed, version: 'v2' }),
      }));
      const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      Object.defineProperty(window.navigator, 'sendBeacon', {
        value: undefined,
        configurable: true,
      });

      const { ANALYTICS_CONSENT_EVENT, ANALYTICS_CONSENT_KEY } =
        await import('@/shared/consent/analyticsConsent');
      const { analytics } = await import('@/lib/monitoring');
      analytics.trackEvent('before_withdrawal');
      allowed = false;
      window.dispatchEvent(
        source === 'same tab'
          ? new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: { analytics_storage: false } })
          : new StorageEvent('storage', { key: ANALYTICS_CONSENT_KEY }),
      );
      allowed = true;
      analytics.trackEvent('after_regrant');
      window.dispatchEvent(new Event('pagehide'));

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/analytics',
        expect.objectContaining({ body: expect.stringContaining('after_regrant') }),
      );
      expect(fetchMock).not.toHaveBeenCalledWith(
        '/api/analytics',
        expect.objectContaining({ body: expect.stringContaining('before_withdrawal') }),
      );
    },
  );
});
