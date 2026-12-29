'use client';

import { useState } from 'react';
import { toEnglishDigits } from '@/shared/utils/numbers';
import type { PersianAddressInput } from '@/features/text-tools/address-fa-to-en';

type AddressFastInputProps = {
  onParsed: (fields: PersianAddressInput) => void;
};

type InputMode = 'fast' | 'accurate';

const modeLabels: Record<InputMode, string> = {
  fast: 'ورود سریع',
  accurate: 'ورود دقیق',
};

const keys = {
  استان: 'province',
  شهر: 'city',
  محله: 'district',
  خیابان: 'street',
  کوچه: 'alley',
  پلاک: 'plaqueNo',
  واحد: 'unit',
  طبقه: 'floor',
  کدپستی: 'postalCode',
  نشانه: 'landmark',
} as const;

const labelPattern =
  /^(استان|شهر|محله|خیابان|کوچه|پلاک|واحد|طبقه|کد[\s‌]*پستی|نشانه)(?:\s*:\s*|\s+|(?=[۰-۹٠-٩0-9]))(.+)$/;

function parseAddressText(text: string) {
  const lines = text
    .split(/[\n,؛،;]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const fields: PersianAddressInput = {
    country: 'ایران',
    province: '',
    city: '',
    district: '',
    street: '',
    alley: '',
    plaqueNo: '',
    unit: '',
    floor: '',
    postalCode: '',
    landmark: '',
  };
  const unassigned: string[] = [];
  const plain: string[] = [];
  let labelled = false;
  for (const line of lines) {
    const match = labelPattern.exec(line);
    if (!match?.[1] || !match[2]) {
      plain.push(line);
      continue;
    }
    labelled = true;
    const label = match[1].replace(/[\s‌]/g, '') as keyof typeof keys;
    const key = keys[label];
    const value = match[2].trim();
    if (Boolean(fields[key]) || !value) {
      unassigned.push(line);
    } else {
      fields[key] = value;
    }
  }
  // Support the older three-line form only when there are no explicit labels.
  const positions = ['province', 'city', 'street'] as const;
  let index = 0;
  for (const line of plain) {
    const digits = toEnglishDigits(line);
    if (!fields.postalCode && /^\d{5}[\s-]?\d{5}$/.test(digits)) {
      fields.postalCode = line;
      continue;
    }
    const position = positions[index];
    if (!labelled && position && !/^[\d\s+-]+$/.test(digits)) {
      fields[position] = line;
      index++;
    } else {
      unassigned.push(line);
    }
  }
  return { fields, unassigned, positional: index > 0 };
}

export default function AddressFastInput({ onParsed }: AddressFastInputProps) {
  const [mode, setMode] = useState<InputMode>('fast');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof parseAddressText> | null>(null);

  const handleParse = () => {
    if (!text.trim()) {
      return;
    }
    const parsed = parseAddressText(text);
    setPreview(parsed);
  };

  const handleConfirm = () => {
    if (!preview) {
      return;
    }
    onParsed(preview.fields);
    setText('');
    setPreview(null);
  };

  return (
    <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-(--text-primary)">ورود آدرس</h3>
        <div className="flex gap-1.5">
          {(Object.keys(modeLabels) as InputMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`btn btn-sm text-[11px] ${mode === m ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setMode(m);
                setPreview(null);
              }}
            >
              {modeLabels[m]}
            </button>
          ))}
        </div>
      </div>

      {mode === 'fast' ? (
        <>
          <p className="text-xs text-(--text-muted)">
            آدرس کامل فارسی خود را اینجا بچسبانید. فیلدها به صورت خودکار استخراج می‌شوند.
          </p>
          <textarea
            autoComplete="off"
            className="w-full min-h-32 rounded-sm border border-(--border-light) bg-(--surface-2) px-3 py-2 text-sm text-(--text-primary) outline-hidden focus-visible:ring-2 focus-visible:ring-primary resize-y"
            placeholder={
              'مثال:\nاستان: تهران\nشهر: تهران\nمحله: ونک\nخیابان: ولیعصر\nپلاک: 12\nکدپستی: 1234567890'
            }
            value={text}
            onChange={(e) => {
              setPreview(null);
              setText(e.target.value);
            }}
            dir="rtl"
            aria-label="آدرس فارسی"
          />
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleParse}
              disabled={!text.trim()}
            >
              استخراج فیلدها
            </button>
            {text.trim() && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setText('');
                  setPreview(null);
                }}
              >
                پاک کردن
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-(--text-muted)">
          از فرم زیر برای ورود دقیق هر فیلد استفاده کنید.
        </p>
      )}

      {preview ? (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-(--text-muted)">
            فیلدهای استخراج‌شده — بررسی و تأیید کنید:
          </div>
          {preview.positional || preview.unassigned.length ? (
            <div
              role="alert"
              className="rounded-md border border-(--border-medium) p-3 text-sm leading-7 wrap-anywhere"
            >
              {preview.positional ? (
                <p>چیدمان سطرهای بدون برچسب را با ترتیب استان، شهر و خیابان بررسی کنید.</p>
              ) : null}
              {preview.unassigned.length ? (
                <p>
                  این بخش‌ها مبهم یا تکراری‌اند و به فرم منتقل نمی‌شوند. پیش از تأیید آن‌ها را در
                  متن بالا اصلاح کنید.
                </p>
              ) : null}
              {preview.unassigned.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ) : null}
          <div className="grid gap-2 text-sm">
            {(
              [
                ['province', 'استان'],
                ['city', 'شهر'],
                ['district', 'محله'],
                ['street', 'خیابان'],
                ['alley', 'کوچه'],
                ['plaqueNo', 'پلاک'],
                ['unit', 'واحد'],
                ['floor', 'طبقه'],
                ['postalCode', 'کدپستی'],
                ['landmark', 'نشانه'],
              ] as const
            ).map(([key, label]) => {
              const value = preview.fields[key];
              return value ? (
                <div
                  key={key}
                  className="flex items-center gap-2 rounded-sm bg-(--surface-2) px-3 py-1.5"
                >
                  <span className="text-xs text-(--text-muted) w-16 shrink-0">{label}:</span>
                  <span className="min-w-0 wrap-anywhere text-(--text-primary)">{value}</span>
                </div>
              ) : null;
            })}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirm}>
            استفاده از فیلدهای استخراج‌شده
          </button>
        </div>
      ) : null}
    </div>
  );
}
