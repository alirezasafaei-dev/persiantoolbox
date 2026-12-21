'use client';

import { useRef, useState } from 'react';
import { Card } from '@/components/ui';
import Input from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/toast-context';
import { isValidNationalId } from '@/shared/utils/validation';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { ResultBadge, getCardTone, copyToClipboard } from './validation-utils';

export default function NationalIdValidator() {
  const { showToast } = useToast();
  const ref = useRef<HTMLInputElement | null>(null);
  const [value, setValue] = useState('');
  const [show, setShow] = useState(true);
  const [copied, setCopied] = useState(false);

  const complete = value.length === 10;
  const ok = complete && isValidNationalId(value);
  const lengthError = value.length > 10 ? 'کد ملی باید دقیقاً ۱۰ رقم باشد.' : undefined;
  const checksumError = complete && !ok ? 'کد ملی وارد شده معتبر نیست.' : undefined;
  const inputError = lengthError ?? checksumError;

  const digitsOnly = (v: string) => toEnglishDigits(v).replace(/\D+/g, '');
  const format = (d: string) => {
    if (d.length <= 3) {
      return d;
    }
    if (d.length <= 6) {
      return `${d.slice(0, 3)}-${d.slice(3)}`;
    }
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  };

  return (
    <Card className={`p-5 md:p-6 space-y-4 ${getCardTone(complete ? value : '', ok)}`}>
      <h1 className="text-xl font-black text-(--text-primary) md:text-2xl">
        اعتبارسنجی کد ملی رایگان
      </h1>
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold text-(--text-primary)">کد ملی</div>
        {complete ? <ResultBadge ok={ok} text={ok ? 'معتبر' : 'نامعتبر'} /> : null}
      </div>
      <Input
        label="کد ملی ۱۰ رقمی"
        type={show ? 'text' : 'password'}
        value={show ? format(value) : value}
        onChange={(e) => setValue(digitsOnly(e.target.value))}
        dir="ltr"
        placeholder="0010350829"
        inputMode="numeric"
        ref={ref}
        helperText="هر ۱۰ رقم کد ملی را وارد کنید."
        {...(inputError ? { error: inputError } : {})}
        endAction={
          <button
            type="button"
            className="text-xs font-semibold text-(--text-muted)"
            onClick={() => setShow((prev) => !prev)}
          >
            {show ? 'مخفی' : 'نمایش'}
          </button>
        }
      />
      <div className="flex items-center justify-between text-xs text-(--text-muted)">
        <span>فرمت استاندارد: ۱۲۳-۴۵۶-۷۸۹۰</span>
        <button
          type="button"
          className="font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!complete}
          onClick={() => copyToClipboard(value, 'nationalId', copied, setCopied, showToast)}
        >
          {copied ? 'کپی شد' : 'کپی مقدار'}
        </button>
      </div>
    </Card>
  );
}
