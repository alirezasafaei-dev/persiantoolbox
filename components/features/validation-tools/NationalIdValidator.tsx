'use client';

import { ValidationField } from './validation-utils';

export default function NationalIdValidator() {
  return (
    <ValidationField
      kind="national"
      heading={
        <h1 className="text-xl font-black text-(--text-primary) md:text-2xl">
          اعتبارسنجی کد ملی رایگان
        </h1>
      }
    />
  );
}
