import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AnalyticsPreferences from '@/components/ui/AnalyticsPreferences';
import { readAnalyticsConsent } from '@/shared/consent/analyticsConsent';

describe('analytics settings never grant advertising consent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });
  it('persists analytics consent while keeping all advertising fields denied', () => {
    const view = render(<AnalyticsPreferences />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(readAnalyticsConsent()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'فعال‌کردن آمار بازدید' }));
    expect(readAnalyticsConsent()).toMatchObject({
      analytics_storage: true,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'خاموش‌کردن آمار بازدید' }));
    view.unmount();
    render(<AnalyticsPreferences />);
    expect(screen.getByRole('button', { name: 'فعال‌کردن آمار بازدید' })).toBeVisible();
    expect(readAnalyticsConsent()?.analytics_storage).toBe(false);
  });
});
