/**
 * Self-hosted analytics for privacy-first monitoring
 * No user data is sent to external services
 */
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  readAnalyticsConsent,
} from '@/shared/consent/analyticsConsent';

type EventData = {
  event: string;
  timestamp: number;
  path: string;
  metadata?: Record<string, unknown>;
};

class AnalyticsClient {
  private static instance: AnalyticsClient;
  private events: EventData[] = [];
  private readonly maxEvents = 100;
  private readonly endpoint = process.env['NEXT_PUBLIC_ANALYTICS_ENDPOINT'] ?? '/api/analytics';
  private readonly enabled = Boolean(process.env['NEXT_PUBLIC_ANALYTICS_ID']);

  private constructor() {
    if (typeof window !== 'undefined') {
      this.setupBeaconOnUnload();
    }
  }

  static getInstance(): AnalyticsClient {
    if (!AnalyticsClient.instance) {
      AnalyticsClient.instance = new AnalyticsClient();
    }
    return AnalyticsClient.instance;
  }

  private hasConsent(): boolean {
    return readAnalyticsConsent()?.analytics_storage === true;
  }

  trackEvent(eventName: string, metadata?: Record<string, unknown>): void {
    if (!this.enabled) {
      return;
    }
    const consent = readAnalyticsConsent();
    if (!consent?.analytics_storage) {
      return;
    }

    const event: EventData = {
      event: eventName,
      timestamp: Date.now(),
      path: typeof window !== 'undefined' ? window.location.pathname : '',
      metadata: {
        ...(metadata ?? {}),
        consentGranted: true,
        consentVersion: consent.version,
      },
    };

    this.events.push(event);

    if (this.events.length >= this.maxEvents) {
      this.flushEvents();
    }
  }

  private flushEvents(): void {
    if (!this.enabled || !this.hasConsent() || this.events.length === 0) {
      this.events = [];
      return;
    }

    const payload = JSON.stringify({
      id: process.env['NEXT_PUBLIC_ANALYTICS_ID'],
      events: this.events,
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(this.endpoint, blob);
      this.events = [];
      return;
    }

    if (typeof fetch === 'function') {
      void fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
    }
    this.events = [];
  }

  private setupBeaconOnUnload(): void {
    if (typeof window !== 'undefined') {
      const flush = () => {
        this.flushEvents();
      };
      window.addEventListener('pagehide', flush);
      window.addEventListener(ANALYTICS_CONSENT_EVENT, () => {
        if (!this.hasConsent()) {
          this.events = [];
        }
      });
      window.addEventListener('storage', (event) => {
        if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) {
          this.events = [];
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flush();
        }
      });
    }
  }
}

export const analytics = AnalyticsClient.getInstance();
