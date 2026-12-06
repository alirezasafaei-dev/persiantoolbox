'use client';

import { useEffect, useState } from 'react';
import { readAnalyticsConsent, writeAnalyticsConsent } from '@/shared/consent/analyticsConsent';
import Button from '@/shared/ui/Button';

export default function AnalyticsPreferences() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    setAllowed(readAnalyticsConsent()?.analytics_storage === true);
  }, []);

  function changeConsent(next: boolean) {
    writeAnalyticsConsent({
      analytics_storage: next,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
      version: 'v2',
    });
    setAllowed(next);
  }

  return (
    <section aria-labelledby="analytics-preferences-heading" className="space-y-3">
      <h2 id="analytics-preferences-heading" className="text-lg font-bold">
        تنظیمات آمار بازدید
      </h2>
      <p className="text-sm text-(--text-muted)">
        آمار اختیاری است. می‌توانید انتخاب خود را در همین صفحه تغییر دهید.
      </p>
      {allowed !== null ? (
        <Button type="button" variant="secondary" onClick={() => changeConsent(!allowed)}>
          {allowed ? 'خاموش‌کردن آمار بازدید' : 'فعال‌کردن آمار بازدید'}
        </Button>
      ) : null}
    </section>
  );
}
