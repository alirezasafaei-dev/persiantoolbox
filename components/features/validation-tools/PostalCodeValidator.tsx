'use client';

import { ValidationField } from './validation-utils';

export default function PostalCodeValidator() {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-(--text-primary)">اعتبارسنجی کد پستی آنلاین</h1>
        <p className="text-sm leading-7 text-(--text-secondary)">
          این ابزار فقط ساختار کد پستی ۱۰ رقمی را بررسی می‌کند و جایگزین استعلام رسمی نشانی از شرکت
          پست نیست.
        </p>
      </div>
      <ValidationField kind="postal" />
    </div>
  );
}
