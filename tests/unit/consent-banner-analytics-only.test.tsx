import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConsentBanner from '@/components/ui/ConsentBanner';
import {
  ANALYTICS_CONSENT_EVENT,
  readAnalyticsConsent,
  writeAnalyticsConsent,
  type AnalyticsConsentState,
} from '@/shared/consent/analyticsConsent';

describe('analytics banner never grants advertising consent', () => {
  const choice: AnalyticsConsentState = {
    analytics_storage: true,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
    version: 'v2',
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });
  it('persists analytics consent while keeping all advertising fields denied', () => {
    render(<ConsentBanner />);
    fireEvent.click(screen.getByRole('button', { name: /پذیرش/ }));
    expect(readAnalyticsConsent()).toMatchObject({
      analytics_storage: true,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
    });
  });

  it.each([false, true])(
    'refuses a stale grant when saving revocation fails (removal denied: %s)',
    (removalDenied) => {
      writeAnalyticsConsent(choice);
      const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
        throw new Error('Storage write denied');
      });
      const removeItem = removalDenied
        ? vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
            throw new Error('Storage removal denied');
          })
        : undefined;
      try {
        writeAnalyticsConsent({ ...choice, analytics_storage: false });
        expect(readAnalyticsConsent()?.analytics_storage).not.toBe(true);
        expect(localStorage.getItem('pt-consent') !== null).toBe(removalDenied);
      } finally {
        setItem.mockRestore();
        removeItem?.mockRestore();
        writeAnalyticsConsent({ ...choice, analytics_storage: false });
      }
      writeAnalyticsConsent(choice);
      expect(readAnalyticsConsent()?.analytics_storage).toBe(true);
    },
  );

  it('keeps analytics denied if accepting the choice fails to persist', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    const listener = vi.fn();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, listener);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('Storage write denied');
    });
    try {
      render(<ConsentBanner />);
      fireEvent.click(screen.getByRole('button', { name: /پذیرش/ }));
      expect(gtag).toHaveBeenLastCalledWith(
        'consent',
        'update',
        expect.objectContaining({ analytics_storage: 'denied' }),
      );
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ detail: expect.objectContaining({ analytics_storage: false }) }),
      );
    } finally {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, listener);
      setItem.mockRestore();
      vi.unstubAllGlobals();
      writeAnalyticsConsent({ ...choice, analytics_storage: false });
    }
  });

  it.each([
    { top: 96, margin: 96, scroll: 0 },
    { top: -25, margin: 0, scroll: 0 },
    { top: 635, margin: 96, scroll: 539 },
    { top: 635, margin: 0, scroll: 549 },
  ])(
    'keeps the start of a tall focused region above the banner and below the header ($top, $margin)',
    ({ top, margin, scroll }) => {
      const move = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      const frame = vi.spyOn(window, 'requestAnimationFrame');
      const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
      try {
        render(
          <>
            <header role="banner" />
            <section aria-label="Receipts" tabIndex={-1} style={{ scrollMarginTop: margin }}>
              <h3>Receipts</h3>
            </section>
            <ConsentBanner />
          </>,
        );
        const region = screen.getByRole('region', { name: 'Receipts' });
        const dialog = screen.getByRole('dialog');
        const header = screen.getByRole('banner');
        rect.mockImplementation(function (this: HTMLElement) {
          if (this === dialog) return new DOMRect(0, 620, 400, 220);
          if (this === region) return new DOMRect(20, top, 300, 2163);
          if (this === header) return new DOMRect(0, 0, 400, 78);
          return new DOMRect();
        });

        region.focus();
        frame.mock.lastCall?.[0](0);
        expect(region).toHaveFocus();
        if (scroll) expect(move).toHaveBeenCalledWith({ top: scroll, behavior: 'instant' });
        else expect(move).not.toHaveBeenCalled();
      } finally {
        rect.mockRestore();
        frame.mockRestore();
        move.mockRestore();
      }
    },
  );

  it('reveals obscured page focus and leaves consent and unobscured focus alone', () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const frame = vi.spyOn(window, 'requestAnimationFrame');
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    try {
      render(
        <>
          <input aria-label="Province" />
          <ConsentBanner />
        </>,
      );
      const province = screen.getByRole('textbox', { name: 'Province' });
      const reject = screen.getByRole('button', { name: 'رد همه کوکی‌ها' });
      const dialog = screen.getByRole('dialog');
      rect.mockImplementation(function (this: HTMLElement) {
        if (this === dialog) return new DOMRect(0, 620, 400, 220);
        if (this === province) return new DOMRect(20, 630, 300, 40);
        return new DOMRect(0, 0, 0, 0);
      });
      const flushFrame = () => frame.mock.lastCall?.[0](0);
      province.focus();
      flushFrame();
      expect(scroll).toHaveBeenCalledWith({ top: 58, behavior: 'instant' });
      expect(document.activeElement).toBe(province);

      scroll.mockClear();
      reject.focus();
      flushFrame();
      expect(scroll).not.toHaveBeenCalled();
      expect(readAnalyticsConsent()).toBeNull();

      rect.mockImplementation(function (this: HTMLElement) {
        if (this === dialog) return new DOMRect(0, 620, 400, 220);
        return new DOMRect(20, 100, 300, 40);
      });
      province.focus();
      flushFrame();
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      frame.mockRestore();
      scroll.mockRestore();
    }
  });
});
