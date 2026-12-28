'use client';
import { useRef } from 'react';
import { ValidationField, type ValidationKind } from './validation-utils';

const order: ValidationKind[] = ['national', 'mobile', 'card', 'sheba', 'postal', 'plate'];

export default function ValidationToolsPage() {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-(--border-light) bg-(--surface-1) px-4 py-2 text-xs font-semibold text-(--text-muted)">
          <span className="h-2 w-2 rounded-full bg-success" />
          ابزارهای اعتبارسنجی - کاملاً آفلاین
        </div>
        <h1 className="text-3xl font-black text-(--text-primary)">اعتبارسنجی داده‌های ایرانی</h1>
        <p className="text-(--text-secondary)">
          کد ملی، موبایل، کارت بانکی، شبا، کدپستی و پلاک خودرو را سریع بررسی کنید.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        {order.map((kind, index) => (
          <ValidationField
            key={kind}
            kind={kind}
            inputRef={(element) => {
              inputs.current[index] = element;
            }}
            {...(index < order.length - 1
              ? { onAdvance: () => inputs.current[index + 1]?.focus() }
              : {})}
          />
        ))}
      </div>
    </div>
  );
}
