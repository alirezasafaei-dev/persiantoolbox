import { useCallback, useEffect, useRef } from 'react';
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  readAnalyticsConsent,
  type AnalyticsConsentState,
} from '@/shared/consent/analyticsConsent';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from './events';

export function useToolFunnel(metadata: { tool_id: string; category?: string }) {
  const stage = useRef<'unstarted' | 'started' | 'closed'>('unstarted');

  useEffect(() => {
    const closeStartedFunnel = () => {
      if (stage.current === 'started') {
        stage.current = 'closed';
      }
    };
    const onConsent = (event: Event) => {
      if (!(event as CustomEvent<AnalyticsConsentState>).detail?.analytics_storage) {
        closeStartedFunnel();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) {
        closeStartedFunnel();
      }
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, onConsent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, onConsent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const start = useCallback(() => {
    if (stage.current !== 'unstarted') {
      return;
    }
    // A late grant must not count the completion of a previously unmeasured attempt.
    if (!readAnalyticsConsent()?.analytics_storage) {
      stage.current = 'closed';
      return;
    }
    stage.current = 'started';
    trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_START, metadata);
  }, [metadata]);

  const complete = useCallback(() => {
    if (stage.current !== 'started') {
      return;
    }
    stage.current = 'closed';
    if (readAnalyticsConsent()?.analytics_storage) {
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, metadata);
    }
  }, [metadata]);

  return { start, complete };
}
