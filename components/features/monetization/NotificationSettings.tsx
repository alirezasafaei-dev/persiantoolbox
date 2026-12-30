'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { usePushNotifications } from '@/shared/hooks/usePushNotifications';
import {
  defaultPreferences,
  loadNotificationPrefs,
  saveNotificationPrefs,
  preferenceKey,
} from './account-utils';

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
  description,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex-1">
        <span className="text-sm text-(--text-primary)">{label}</span>
        {description ? <p className="text-xs text-(--text-muted) mt-0.5">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={onChange}
        disabled={disabled}
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors duration-(--motion-fast) ${
          checked ? 'bg-primary' : 'bg-(--color-secondary)'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white transition-transform duration-(--motion-fast) ${
            checked ? 'translate-x-8 rtl:-translate-x-8' : 'translate-x-1 rtl:-translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function NotificationSettings({
  owner,
  pushEnabled,
}: {
  owner: string;
  pushEnabled: boolean;
}) {
  const [prefs, setPrefs] = useState(() => loadNotificationPrefs(owner));
  const [saveError, setSaveError] = useState(false);
  const [pushError, setPushError] = useState(false);
  const push = usePushNotifications(pushEnabled);
  const unavailable = push.isDenied
    ? 'مجوز اعلان در مرورگر بسته است.'
    : 'اعلان فشاری برای این مرورگر یا سرویس در دسترس نیست.';

  function update(key?: 'emailNotifications' | 'historyReminders') {
    try {
      if (key) {
        const next = { ...prefs, [key]: !prefs[key] };
        saveNotificationPrefs(next, owner);
        setPrefs(next);
      } else {
        localStorage.removeItem(preferenceKey(owner));
        setPrefs({ ...defaultPreferences });
      }
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }
  async function togglePush() {
    setPushError(false);
    const confirmed = await (push.isSubscribed ? push.unsubscribe() : push.subscribe());
    setPushError(!confirmed);
  }
  return (
    <section className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
      <h3 className="text-lg font-bold text-(--text-primary) mb-3">تنظیمات اعلان‌ها</h3>
      <div className="space-y-3">
        <p className="text-sm text-(--text-secondary)">
          ترجیحات ایمیل و یادآوری این حساب فقط در همین مرورگر ذخیره می‌شوند. تغییر این دو گزینه
          ارسال پیام یا ثبت تاریخچه را فعال نمی‌کند.
        </p>
        <ToggleSwitch
          checked={prefs.emailNotifications}
          onChange={() => update('emailNotifications')}
          label="اعلان‌های ایمیلی"
        />
        <ToggleSwitch
          checked={prefs.historyReminders}
          onChange={() => update('historyReminders')}
          label="یادآوری تاریخچه"
        />
        <Button type="button" variant="tertiary" onClick={() => update()}>
          حذف ترجیحات محلی
        </Button>
        {saveError ? (
          <p role="alert">
            تغییر ترجیحات ذخیره نشد. دسترسی به حافظه مرورگر را بررسی و دوباره تلاش کنید.
          </p>
        ) : null}
        {push.isSupported ? (
          <ToggleSwitch
            checked={push.isSubscribed}
            onChange={() => void togglePush()}
            disabled={push.isLoading}
            label="اعلان‌های فشاری مرورگر"
            description="این مجوز به مرورگر مربوط است و پس از خروج از حساب هم می‌ماند. با فعال‌سازی، نشانی اشتراک و کلیدهای اعلان به سرور فرستاده می‌شوند. در مرورگر مشترک فعال نکنید."
          />
        ) : (
          <p className="text-xs text-(--text-muted) bg-(--surface-2) rounded-md p-3">
            {push.isLoading ? 'در حال بررسی وضعیت اعلان مرورگر…' : unavailable}
          </p>
        )}
        {pushError ? (
          <p role="alert">
            تغییر وضعیت اعلان تأیید نشد. اتصال و مجوز اعلان مرورگر را بررسی کنید و دوباره تلاش کنید.
          </p>
        ) : null}
      </div>
    </section>
  );
}
