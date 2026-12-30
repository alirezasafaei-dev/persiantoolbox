export type AnalyticsConsentState = {
  ad_storage: boolean;
  ad_user_data: boolean;
  ad_personalization: boolean;
  analytics_storage: boolean;
  version: 'v2';
};

export const ANALYTICS_CONSENT_KEY = 'pt-consent';
export const ANALYTICS_CONSENT_EVENT = 'pt:analytics-consent';
let consentWriteFailed = false;

export function readAnalyticsConsent(): AnalyticsConsentState | null {
  if (typeof window === 'undefined' || consentWriteFailed) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AnalyticsConsentState>;
    if (parsed?.version !== 'v2' || typeof parsed.analytics_storage !== 'boolean') {
      return null;
    }
    return consentState(parsed.analytics_storage);
  } catch {
    return null;
  }
}

function consentState(allowed: boolean): AnalyticsConsentState {
  return {
    version: 'v2',
    analytics_storage: allowed,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  };
}

export function analyticsChoice() {
  if (consentWriteFailed) {
    return 'failed' as const;
  }
  const decision = readAnalyticsConsent();
  if (!decision) {
    return 'unset' as const;
  }
  return decision.analytics_storage ? ('granted' as const) : ('denied' as const);
}

export function chooseAnalytics(allowed: boolean) {
  return writeAnalyticsConsent(consentState(allowed));
}

export function writeAnalyticsConsent(state: AnalyticsConsentState): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const decision = consentState(state.version === 'v2' && state.analytics_storage === true);
  let persisted = false;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, JSON.stringify(decision));
    persisted = true;
  } catch {
    if (!decision.analytics_storage) {
      try {
        window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
      } catch {
        // The current page still rejects the stored grant.
      }
    }
  }

  consentWriteFailed = !persisted;
  const detail = persisted ? decision : consentState(false);
  window.dispatchEvent(new CustomEvent<AnalyticsConsentState>(ANALYTICS_CONSENT_EVENT, { detail }));
  return persisted;
}
