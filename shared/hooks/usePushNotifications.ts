'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type PushNotificationState = 'unsupported' | 'denied' | 'default' | 'subscribed' | 'loading';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function confirmed(path: string, data: Record<string, string>) {
  const response = await fetch(path, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8000),
  });
  return response.ok && (await response.json())?.ok === true;
}

export function usePushNotifications(serverEnabled = true) {
  const [state, setState] = useState<PushNotificationState>('loading');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const key = serverEnabled ? process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'] : undefined;

  useEffect(() => {
    if (
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      setState('unsupported');
      return;
    }
    if (Notification.permission === 'denied') {
      setState('denied');
      return;
    }
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) {
        active = false;
        setState('unsupported');
      }
    }, 8000);
    async function init() {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (active) {
          registrationRef.current = registration;
          setState(subscription ? 'subscribed' : 'default');
        }
      } catch {
        if (active) {
          setState('unsupported');
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void init();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      registrationRef.current = null;
    };
  }, []);

  const unsubscribe = useCallback(async (): Promise<boolean> => {
    const registration = registrationRef.current;
    if (!registration || pending.current || state !== 'subscribed') {
      return false;
    }
    pending.current = true;
    setBusy(true);
    try {
      const current = await registration.pushManager.getSubscription();
      if (current) {
        if (!(await confirmed('/api/push/unsubscribe', { endpoint: current.endpoint }))) {
          return false;
        }
        if (!(await current.unsubscribe())) {
          return false;
        }
      }
      setState('default');
      return true;
    } catch {
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [state]);

  const subscribe = useCallback(async (): Promise<boolean> => {
    if (pending.current) {
      return false;
    }
    if (state === 'subscribed') {
      return true;
    }
    const registration = registrationRef.current;
    if (!registration || !key || state !== 'default') {
      return false;
    }
    pending.current = true;
    setBusy(true);
    let created: PushSubscription | null = null;
    try {
      const applicationServerKey = urlBase64ToUint8Array(key);
      const permission =
        Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'default');
        return false;
      }
      // A different tab may have enabled push since the initial read. Never
      // cancel that subscription or claim it for another signed-in user.
      if (await registration.pushManager.getSubscription()) {
        setState('subscribed');
        return true;
      }
      created = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      const { auth, p256dh } = created.toJSON().keys ?? {};
      if (
        !auth ||
        !p256dh ||
        !(await confirmed('/api/push/subscribe', { endpoint: created.endpoint, p256dh, auth }))
      ) {
        return false;
      }
      created = null;
      setState('subscribed');
      return true;
    } catch {
      return false;
    } finally {
      if (created) {
        const removed = await created.unsubscribe().catch(() => false);
        if (!removed) {
          setState('subscribed');
        }
      }
      pending.current = false;
      setBusy(false);
    }
  }, [key, state]);

  return {
    state,
    subscribe,
    unsubscribe,
    isSupported: state === 'subscribed' || (state === 'default' && !!key),
    isSubscribed: state === 'subscribed',
    isDenied: state === 'denied',
    isLoading: state === 'loading' || busy,
  };
}
