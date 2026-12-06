import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ServiceWorkerRegistration from '@/components/ui/ServiceWorkerRegistration';
import { POPUP_TIMING } from '@/lib/client/popupEngagement';
import {
  ANALYTICS_CONSENT_EVENT,
  writeAnalyticsConsent,
  type AnalyticsConsentState,
} from '@/shared/consent/analyticsConsent';

const rejectedConsent: AnalyticsConsentState = {
  ad_storage: false,
  ad_user_data: false,
  ad_personalization: false,
  analytics_storage: false,
  version: 'v2',
};

const acceptedConsent: AnalyticsConsentState = {
  ad_storage: true,
  ad_user_data: true,
  ad_personalization: true,
  analytics_storage: true,
  version: 'v2',
};

function dispatchInstallPrompt(outcome: 'accepted' | 'dismissed' = 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  };
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome });
  act(() => window.dispatchEvent(event));
  return event;
}

async function passInstallDelay() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(POPUP_TIMING.PWA_INSTALL_DELAY_MS);
  });
}

describe('ServiceWorkerRegistration consent coordination', () => {
  const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue({ scope: '/' }),
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
    if (originalServiceWorker) {
      Object.defineProperty(navigator, 'serviceWorker', originalServiceWorker);
    } else {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('offers installation after the delay without assuming consent', async () => {
    render(<ServiceWorkerRegistration />);
    const installEvent = dispatchInstallPrompt();
    expect(screen.queryByText('نصب اپلیکیشن')).not.toBeInTheDocument();

    await passInstallDelay();

    expect(screen.getByText('نصب اپلیکیشن')).toBeVisible();
    expect(installEvent.prompt).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'نصب', exact: true }));
    });
    expect(installEvent.prompt).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('pt-consent')).toBeNull();
  });

  it('keeps a single root worker even when push is supported', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'PushManager');
    Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} });
    try {
      render(<ServiceWorkerRegistration />);
      expect(navigator.serviceWorker.register).toHaveBeenCalledTimes(1);
      expect(navigator.serviceWorker.register).toHaveBeenCalledWith('/sw.js');
    } finally {
      if (original) {
        Object.defineProperty(window, 'PushManager', original);
      } else {
        Reflect.deleteProperty(window, 'PushManager');
      }
    }
  });

  it.each([
    ['accepted', acceptedConsent],
    ['rejected', rejectedConsent],
  ] as const)('keeps installation available when analytics consent is %s', async (_, consent) => {
    render(<ServiceWorkerRegistration />);
    dispatchInstallPrompt();
    await passInstallDelay();
    expect(screen.getByText('نصب اپلیکیشن')).toBeVisible();

    act(() => writeAnalyticsConsent(consent));

    expect(screen.getByText('نصب اپلیکیشن')).toBeVisible();
  });

  it('keeps a previously dismissed install invitation hidden', async () => {
    window.localStorage.setItem('pt-consent', JSON.stringify(rejectedConsent));
    window.localStorage.setItem('pwa-install-dismissed', '1');
    render(<ServiceWorkerRegistration />);
    dispatchInstallPrompt();

    await passInstallDelay();

    expect(screen.queryByText('نصب اپلیکیشن')).not.toBeInTheDocument();
  });

  it('cleans up visible install UI after appinstalled', async () => {
    window.localStorage.setItem('pt-consent', JSON.stringify(rejectedConsent));
    render(<ServiceWorkerRegistration />);
    dispatchInstallPrompt('accepted');
    await passInstallDelay();
    expect(screen.getByText('نصب اپلیکیشن')).toBeVisible();

    act(() => window.dispatchEvent(new Event('appinstalled')));

    expect(screen.queryByText('نصب اپلیکیشن')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('pwa-install-dismissed')).toBe('1');
  });

  it('waits for the browser install event and delay when storage reads fail', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    try {
      render(<ServiceWorkerRegistration />);
      await passInstallDelay();
      expect(screen.queryByText('نصب اپلیکیشن')).not.toBeInTheDocument();

      const installEvent = dispatchInstallPrompt();
      expect(screen.getByText('نصب اپلیکیشن')).toBeVisible();
      expect(installEvent.prompt).not.toHaveBeenCalled();
    } finally {
      getItem.mockRestore();
    }
  });

  it('cleans up browser install listeners and uses no analytics consent listener', () => {
    const addEventListener = vi.spyOn(window, 'addEventListener');
    const removeEventListener = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<ServiceWorkerRegistration />);
    try {
      expect(addEventListener.mock.calls.map(([eventName]) => eventName)).not.toContain(
        ANALYTICS_CONSENT_EVENT,
      );
      unmount();
      for (const name of ['beforeinstallprompt', 'appinstalled']) {
        const listener = addEventListener.mock.calls.find(([eventName]) => eventName === name)?.[1];
        expect(listener).toBeDefined();
        expect(removeEventListener).toHaveBeenCalledWith(name, listener);
      }
    } finally {
      addEventListener.mockRestore();
      removeEventListener.mockRestore();
    }
  });
});
