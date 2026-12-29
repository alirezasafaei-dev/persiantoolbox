'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Card } from '@/components/ui';
import Input from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/toast-context';
import { writeClipboardText } from '@/shared/utils/clipboard';
import { toEnglishDigits } from '@/shared/utils/numbers';
import {
  isValidCardNumber,
  isValidIranianMobile,
  isValidIranianPlate,
  isValidIranianPostalCode,
  isValidIranianSheba,
  isValidNationalId,
  normalizeIranianMobile,
} from '@/shared/utils/validation';

// Firefox can restore both form values and a button's dynamic disabled state on reload.
export const localControlProps = { autoComplete: 'off' } as const;

const fields = {
  national: {
    title: 'کد ملی',
    label: 'کد ملی ۱۰ رقمی',
    placeholder: '0010350829',
    validate: isValidNationalId,
    hint: 'فقط قالب و رقم کنترل کد ملی بررسی می‌شود. هویت فرد استعلام نمی‌شود.',
    error: 'کد ملی وارد شده معتبر نیست.',
  },
  mobile: {
    title: 'شماره موبایل',
    label: 'موبایل ایران',
    placeholder: '09xx xxx xxxx',
    validate: isValidIranianMobile,
    hint: 'پیش‌شماره‌های ۰، ‎+۹۸، ۹۸ و ۰۰۹۸ یا شماره بدون صفر پذیرفته می‌شوند. فقط قالب بررسی می‌شود.',
    error: 'شماره موبایل را با ۱۰ رقم پس از پیش‌شماره و بدون حرف وارد کنید.',
  },
  card: {
    title: 'کارت بانکی',
    label: 'شماره کارت ۱۶ رقمی',
    placeholder: 'xxxx-xxxx-xxxx-xxxx',
    validate: isValidCardNumber,
    hint: 'الگوریتم لون (Luhn) فقط ساختار شماره را بررسی می‌کند. بانک، حساب و مالک کارت استعلام نمی‌شوند.',
    error: 'شماره کارت باید دقیقاً ۱۶ رقم و دارای رقم کنترل معتبر باشد.',
  },
  sheba: {
    title: 'شماره شبا',
    label: 'شبا (IR)',
    placeholder: 'IRxx xxxx xxxx xxxx xxxx xxxx xx',
    validate: isValidIranianSheba,
    hint: 'فقط ساختار شبای ایران و باقیمانده تقسیم بر ۹۷ بررسی می‌شود. حساب و صاحب آن استعلام نمی‌شوند.',
    error: 'شبای ایران باید شامل IR و دقیقاً ۲۴ رقم با رقم‌های کنترل معتبر باشد.',
  },
  postal: {
    title: 'کد پستی',
    label: 'کدپستی ۱۰ رقمی',
    placeholder: '12345-67890',
    validate: isValidIranianPostalCode,
    hint: 'قالب کد پستی ۱۲۳۴۵-۶۷۸۹۰ است. نشانی استعلام نمی‌شود.',
    error: 'کد پستی باید دقیقاً ۱۰ رقم باشد. حرف و ۱۰ رقم یکسان پذیرفته نمی‌شود.',
  },
  plate: {
    title: 'پلاک خودرو',
    label: 'فرمت پلاک ایران',
    placeholder: '12ب34567',
    validate: isValidIranianPlate,
    hint: 'فقط قالب پلاک ملی خودرو با دو رقم، حرف، سه رقم و کد دو رقمی بررسی می‌شود. پلاک‌های ویژه و موتور پوشش کامل ندارند. این ابزار استعلام صدور یا مالکیت نمی‌کند.',
    error: 'قالب پشتیبانی‌شده را بررسی کنید. هیچ بخش عددی نباید تماماً صفر باشد.',
  },
};

export type ValidationKind = keyof typeof fields;

function group(value: string, widths: number[], separator: string) {
  const parts: string[] = [];
  let from = 0;
  for (const width of widths) {
    if (from + width >= value.length) {
      break;
    }
    parts.push(value.slice(from, from + width));
    from += width;
  }
  parts.push(value.slice(from));
  return parts.join(separator);
}

// Only add grouping to compatible characters. Keep invalid text and any excess digits visible.
function parse(kind: ValidationKind, input: string) {
  const raw = toEnglishDigits(input).trim();
  if (kind === 'mobile') {
    const number = normalizeIranianMobile(raw);
    // A ten-digit number starting in 98 may still be the start of 98 + ten digits.
    const ambiguous = /^98\d{8}$/.test(raw);
    return {
      value: number ?? raw,
      display: number && !ambiguous ? group(number, [4, 3], ' ') : raw,
    };
  }
  if (kind === 'plate') {
    return { value: raw, display: raw };
  }
  if (kind === 'sheba') {
    const entered = raw.replace(/^ir/i, 'IR');
    const body = entered.replace(/^IR/, '');
    if (!/^[\s\d-]*$/.test(body) || /^-|-$|[\s-]{2}/.test(entered)) {
      return { value: entered, display: entered };
    }
    const compact = entered.replace(/[\s-]/g, '');
    const value = /^\d{24}$/.test(compact) ? `IR${compact}` : compact;
    return { value, display: group(value, [4, 4, 4, 4, 4, 4], ' ') };
  }
  const digits = raw.replace(/[\s-]/g, '');
  if (
    !/^\d+$/.test(digits) ||
    /^-|-$|[\s-]{2}/.test(raw) ||
    (kind === 'postal' && !/^(?:\d+|\d{5}[\s-]\d+)$/.test(raw))
  ) {
    return { value: raw, display: raw };
  }
  const widths = { national: [3, 3], postal: [5], card: [4, 4, 4] }[kind];
  return { value: digits, display: group(digits, widths, '-') };
}

type ValidationFieldProps = {
  kind: ValidationKind;
  inputRef?: Ref<HTMLInputElement>;
  onAdvance?: () => void;
  heading?: ReactNode;
  standalone?: boolean;
};

export function ValidationField({
  kind,
  inputRef,
  onAdvance,
  heading,
  standalone,
}: ValidationFieldProps) {
  const { showToast } = useToast();
  const [input, setInput] = useState('');
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const revision = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const field = fields[kind];
  const { value, display } = parse(kind, input);
  const maskable = kind === 'national' || kind === 'card' || kind === 'sheba';
  const ok = field.validate(value);
  const incomplete = kind === 'national' && /^\d{1,9}$/.test(value);
  const showBadge = !!value && !incomplete;
  const error =
    kind === 'national' && /^\d{11,}$/.test(value)
      ? 'کد ملی باید دقیقاً ۱۰ رقم باشد.'
      : field.error;
  const Title = standalone ? 'h1' : 'h2';

  useEffect(
    () => () => {
      revision.current++;
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const change = (next: string) => {
    revision.current++;
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    setCopied(false);
    setInput(next);
  };
  const copy = async () => {
    if (!ok || pending) {
      return;
    }
    const id = ++revision.current;
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    setPending(true);
    try {
      await writeClipboardText(value);
      if (revision.current !== id) {
        return;
      }
      setCopied(true);
      showToast('کپی شد', 'success');
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      if (revision.current !== id) {
        return;
      }
      setCopied(false);
      showToast('کپی انجام نشد', 'error');
    } finally {
      setPending(false);
    }
  };

  const inputMode = kind === 'plate' || kind === 'sheba' ? 'text' : 'numeric';
  const tone = ok
    ? 'bg-[rgb(var(--color-success-rgb)/0.08)] border-[rgb(var(--color-success-rgb)/0.3)]'
    : 'bg-[rgb(var(--color-danger-rgb)/0.08)] border-[rgb(var(--color-danger-rgb)/0.3)]';
  return (
    <Card className={`p-5 md:p-6 min-w-0 space-y-4 ${showBadge ? tone : ''}`}>
      {heading}
      <div className="flex items-center justify-between gap-2">
        <Title className="text-sm font-bold text-(--text-primary)">{field.title}</Title>
        <span role="status">
          {showBadge ? (
            <span
              className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                ok
                  ? 'bg-[rgb(var(--color-success-rgb)/0.16)] text-success'
                  : 'bg-[rgb(var(--color-danger-rgb)/0.12)] text-danger'
              }`}
            >
              {ok ? 'معتبر' : 'نامعتبر'}
            </span>
          ) : null}
        </span>
      </div>
      <ClientReadyForm className="space-y-4">
        <Input
          ref={inputRef}
          label={field.label}
          type={hidden ? 'password' : 'text'}
          dir="ltr"
          className="font-mono tabular-nums"
          inputMode={kind === 'mobile' ? 'tel' : inputMode}
          {...localControlProps}
          spellCheck={false}
          value={hidden ? value : display}
          placeholder={field.placeholder}
          onBlur={() => {
            // Commit a completed number once. Refocusing must not move the caret or undo the prefix.
            if (kind === 'mobile' && ok) {
              setInput(value);
            }
          }}
          onChange={(event) => change(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && onAdvance && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onAdvance();
            }
          }}
          error={showBadge && !ok ? error : undefined}
          {...(incomplete ? { helperText: 'هر ۱۰ رقم کد ملی را وارد کنید.' } : {})}
        />
        {kind !== 'plate' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-(--text-muted)">
            {maskable ? (
              <button
                type="button"
                className="font-semibold py-2"
                onClick={() => setHidden((v) => !v)}
              >
                {hidden ? 'نمایش' : 'مخفی'}
              </button>
            ) : null}
            <button
              type="button"
              className="font-semibold py-2 text-primary disabled:cursor-not-allowed disabled:opacity-50"
              {...localControlProps}
              disabled={!ok || pending}
              onClick={copy}
            >
              {copied ? 'کپی شد' : 'کپی مقدار'}
            </button>
          </div>
        ) : null}
      </ClientReadyForm>
      <p className="text-xs leading-6 text-(--text-muted)">{field.hint}</p>
    </Card>
  );
}
