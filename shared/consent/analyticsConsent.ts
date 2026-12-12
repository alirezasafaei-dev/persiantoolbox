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
    if (parsed.version !== 'v2') {
      return null;
    }
    return {
      ad_storage: parsed.ad_storage === true,
      ad_user_data: parsed.ad_user_data === true,
      ad_personalization: parsed.ad_personalization === true,
      analytics_storage: parsed.analytics_storage === true,
      version: 'v2',
    };
  } catch {
    return null;
  }
}

export function writeAnalyticsConsent(state: AnalyticsConsentState): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  let persisted = false;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, JSON.stringify(state));
    persisted = true;
  } catch {
    if (!state.analytics_storage) {
      try {
        window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
      } catch {
        // The current page still rejects the stored grant.
      }
    }
  }

  consentWriteFailed = !persisted;
  const detail: AnalyticsConsentState = persisted
    ? state
    : {
        analytics_storage: false,
        ad_storage: false,
        ad_user_data: false,
        ad_personalization: false,
        version: 'v2',
      };
  window.dispatchEvent(new CustomEvent<AnalyticsConsentState>(ANALYTICS_CONSENT_EVENT, { detail }));
  return persisted;
}
