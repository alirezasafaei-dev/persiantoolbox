import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePushNotifications } from '@/shared/hooks/usePushNotifications';

describe('push subscription worker ownership', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');

  beforeEach(() => {
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (original) {
      Object.defineProperty(navigator, 'serviceWorker', original);
    } else {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('reads the existing subscription from the shared root registration without prompting', async () => {
    const subscription = { unsubscribe: vi.fn() };
    const registration = {
      pushManager: { getSubscription: vi.fn().mockResolvedValue(subscription) },
    };
    const register = vi.fn().mockResolvedValue(registration);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register, ready: Promise.resolve(registration) },
    });
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(registration.pushManager.getSubscription).toHaveBeenCalledTimes(1);
    expect(subscription.unsubscribe).not.toHaveBeenCalled();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  function mockWorker(active = true) {
    const current = {
      endpoint: 'https://push.example.invalid/subscription',
      unsubscribe: vi.fn(async () => true),
      toJSON: () => ({ keys: { p256dh: 'browser-public', auth: 'browser-auth' } }),
    };
    const subscribe = vi.fn(async () => current);
    const getSubscription = vi.fn(async () => (active ? current : null));
    const registration = { pushManager: { getSubscription, subscribe } };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
      },
    });
    const api = vi.fn(async (..._args: [string, RequestInit]) => Response.json({ ok: true }));
    vi.stubGlobal('fetch', api);
    return { current, api, subscribe, getSubscription };
  }

  it('does not unsubscribe locally or present success on a failed or negative server reply', async () => {
    const { api, current } = mockWorker();
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
    for (const reply of [new Response(null, { status: 503 }), Response.json({ ok: false })]) {
      api.mockResolvedValueOnce(reply);
      await act(async () => {
        expect(await result.current.unsubscribe()).toBe(false);
      });
      expect(current.unsubscribe).not.toHaveBeenCalled();
      expect(result.current.isSubscribed).toBe(true);
    }
    await act(async () => {
      expect(await result.current.unsubscribe()).toBe(true);
    });
    expect(result.current.isSubscribed).toBe(false);
    expect(current.unsubscribe).toHaveBeenCalledOnce();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it('preserves an existing browser subscription and asks for no permission on repeated enable', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', btoa('unit fixture'));
    const { api, current, subscribe } = mockWorker();
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
    await act(async () => {
      await result.current.subscribe();
    });
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
    expect(current.unsubscribe).not.toHaveBeenCalled();
    expect(result.current.isSubscribed).toBe(true);
  });

  it('does not ask for permission without configured browser support', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', '');
    const { api, subscribe } = mockWorker(false);
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isSupported).toBe(false);
    await act(async () => {
      expect(await result.current.subscribe()).toBe(false);
    });
    expect(subscribe).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it('uses the existing flat route contract only after a click and rolls back an unconfirmed registration', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', btoa('unit fixture'));
    const { api, current } = mockWorker(false);
    vi.mocked(Notification.requestPermission).mockResolvedValue('granted');
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(Response.json({ ok: false }));
    await act(async () => {
      expect(await result.current.subscribe()).toBe(false);
    });
    const call = api.mock.calls[0];
    if (!call) throw new Error('Missing subscription request');
    const [url, init] = call;
    expect(url).toBe('/api/push/subscribe');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      endpoint: current.endpoint,
      ...current.toJSON().keys,
    });
    expect(current.unsubscribe).toHaveBeenCalledOnce();
    expect(result.current.isSubscribed).toBe(false);
    await act(async () => {
      expect(await result.current.subscribe()).toBe(true);
    });
    expect(result.current.isSubscribed).toBe(true);
  });

  it('only offers removal when the server cannot send messages, preserving an existing device registration', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', btoa('unit fixture'));
    const { api, current } = mockWorker();
    const { result } = renderHook(() => usePushNotifications(false));
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
    await act(async () => {
      expect(await result.current.unsubscribe()).toBe(true);
    });
    await act(async () => {
      expect(await result.current.subscribe()).toBe(false);
    });
    expect(current.unsubscribe).toHaveBeenCalledOnce();
    expect(api).toHaveBeenCalledTimes(1);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(result.current.isSupported).toBe(false);
  });

  it('keeps the existing switch on when the device declines removal', async () => {
    const { current } = mockWorker();
    current.unsubscribe.mockResolvedValueOnce(false);
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isSubscribed).toBe(true));
    await act(async () => {
      expect(await result.current.unsubscribe()).toBe(false);
    });
    expect(result.current.isSubscribed).toBe(true);
  });

  it('preserves a registration that appeared in another tab without posting it for this account', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', btoa('unit fixture'));
    const { api, current, getSubscription, subscribe } = mockWorker(false);
    const { result } = renderHook(() => usePushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    getSubscription.mockResolvedValueOnce(current);
    vi.mocked(Notification.requestPermission).mockResolvedValue('granted');
    await act(async () => {
      await result.current.subscribe();
    });
    expect(result.current.isSubscribed).toBe(true);
    expect(api).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(current.unsubscribe).not.toHaveBeenCalled();
  });
});
