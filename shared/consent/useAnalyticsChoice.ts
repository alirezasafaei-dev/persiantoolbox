'use client';

import { useSyncExternalStore } from 'react';
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  analyticsChoice,
} from './analyticsConsent';

function subscribe(onChange: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) {
      onChange();
    }
  };
  window.addEventListener(ANALYTICS_CONSENT_EVENT, onChange);
  window.addEventListener('storage', storage);
  window.addEventListener('pageshow', onChange);
  return () => {
    window.removeEventListener(ANALYTICS_CONSENT_EVENT, onChange);
    window.removeEventListener('storage', storage);
    window.removeEventListener('pageshow', onChange);
  };
}

export function useAnalyticsChoice() {
  return useSyncExternalStore(subscribe, analyticsChoice, () => 'loading' as const);
}
