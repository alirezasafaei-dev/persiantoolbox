'use client';

import { Button } from '@/components/ui';
import { chooseAnalytics } from '@/shared/consent/analyticsConsent';
import { useAnalyticsChoice } from '@/shared/consent/useAnalyticsChoice';

const status = {
  granted: 'تحلیل بازدید در این مرورگر مجاز است.',
  denied: 'تحلیل بازدید غیرفعال است.',
  loading: 'در حال بررسی انتخاب مرورگر…',
  failed: 'تحلیل بازدید در این صفحه غیرفعال است.',
  unset: 'هنوز انتخابی ثبت نشده است. تحلیل بازدید غیرفعال است.',
};

export default function AnalyticsSettings() {
  const choice = useAnalyticsChoice();
  const enabled = choice === 'granted';
  return (
    <section
      id="cookie-settings"
      aria-label="تنظیمات کوکی‌ها"
      tabIndex={-1}
      className="section-surface scroll-mt-24 space-y-3 rounded-lg p-5 md:p-6"
    >
      <h2 className="text-lg font-bold text-(--text-primary)">تنظیمات کوکی‌ها</h2>
      <p className="text-sm leading-7 text-(--text-secondary)">
        تحلیل بازدید اختیاری است. می‌توانید انتخاب این مرورگر را هر زمان تغییر دهید. امکانات
        تبلیغاتی تحلیل بازدید غیرفعال می‌ماند. کوکی‌های ضروری ورود و امنیت به این انتخاب وابسته
        نیستند.
      </p>
      <p role="status" className="text-sm font-bold">
        {status[choice]}
      </p>
      {choice === 'failed' && (
        <p role="alert">
          انتخاب شما ذخیره نشد. تحلیل در این صفحه متوقف است. دسترسی به حافظهٔ مرورگر را بررسی کنید و
          دوباره تلاش کنید.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {!enabled && (
          <Button disabled={choice === 'loading'} onClick={() => chooseAnalytics(true)}>
            پذیرش تحلیل بازدید
          </Button>
        )}
        {choice !== 'denied' && (
          <Button
            variant="secondary"
            disabled={choice === 'loading'}
            onClick={() => chooseAnalytics(false)}
          >
            {enabled ? 'لغو رضایت تحلیل بازدید' : 'رد تحلیل بازدید'}
          </Button>
        )}
      </div>
    </section>
  );
}
