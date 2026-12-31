'use client';

import { useState, useCallback } from 'react';
import { Card } from '@/components/ui';
import Button from '@/shared/ui/Button';
import CopyResultButton from '@/shared/ui/CopyResultButton';

const CHARSETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?',
  persian: 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی',
} as const;

type CharsetKey = keyof typeof CHARSETS;

function generatePassword(length: number, charsets: CharsetKey[]): string {
  if (!charsets.length || !Number.isInteger(length) || length < 8 || length > 64) {
    return '';
  }
  const groups = charsets.map((key) => CHARSETS[key]);
  const pool = groups.join('');
  // Reject the incomplete byte range and whole draws missing a requested group.
  // Bounded retries fail closed even if the platform returns unusable samples.
  const limit = 256 - (256 % pool.length);
  const bytes = new Uint8Array(256);
  let candidate = '';
  for (let batch = 0; batch < 64; batch++) {
    window.crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= limit) {
        continue;
      }
      candidate += pool.charAt(byte % pool.length);
      if (candidate.length === length) {
        const chars = Array.from(candidate);
        if (groups.every((group) => chars.some((c) => group.includes(c)))) {
          return candidate;
        }
        candidate = '';
      }
    }
  }
  return '';
}

function calculateStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  let score = 0;
  if (password.length >= 8) {
    score++;
  }
  if (password.length >= 12) {
    score++;
  }
  if (password.length >= 16) {
    score++;
  }
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score++;
  }
  if (/\d/.test(password)) {
    score++;
  }
  if (Array.from(password).some((c) => CHARSETS.symbols.includes(c))) {
    score++;
  }
  if (/[ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]/.test(password)) {
    score++;
  }

  if (score <= 2) {
    return { score, label: 'ضعیف', color: 'text-danger' };
  }
  if (score <= 4) {
    return { score, label: 'متوسط', color: 'text-warning' };
  }
  if (score <= 5) {
    return { score, label: 'قوی', color: 'text-success' };
  }
  return { score, label: 'بسیار قوی', color: 'text-success' };
}

export default function PersianPasswordGenerator() {
  const [length, setLength] = useState(16);
  const [selectedCharsets, setSelectedCharsets] = useState<CharsetKey[]>([
    'uppercase',
    'lowercase',
    'numbers',
  ]);
  const [password, setPassword] = useState('');
  const [failed, setFailed] = useState(false);
  function invalidate() {
    setPassword('');
    setFailed(false);
  }

  const generate = useCallback(() => {
    invalidate();
    try {
      const pwd = generatePassword(length, selectedCharsets);
      setPassword(pwd);
      setFailed(!pwd);
    } catch {
      setFailed(true);
    }
  }, [length, selectedCharsets]);

  const toggleCharset = useCallback((key: CharsetKey) => {
    invalidate();
    setSelectedCharsets((prev) =>
      prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key],
    );
  }, []);

  const strength = password ? calculateStrength(password) : null;

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-6">
        <h1 className="text-2xl font-bold text-(--text-primary)">تولید رمز عبور قوی</h1>
        <p className="text-sm text-(--text-muted)">
          رمز عبور قوی با کاراکترهای فارسی و انگلیسی تولید کنید. تمام پردازش‌ها محلی است.
        </p>

        <div>
          <label className="block text-sm font-medium text-(--text-primary) mb-2">
            طول رمز عبور: {length}
          </label>
          <input
            type="range"
            autoComplete="off"
            ref={(slider) => {
              // Firefox may restore the native range before React hydrates the default.
              if (slider && slider.valueAsNumber !== length) {
                slider.valueAsNumber = length;
              }
            }}
            min="8"
            max="64"
            value={length}
            onChange={(e) => {
              invalidate();
              setLength(Number(e.target.value));
            }}
            className="w-full"
            aria-label="طول رمز عبور"
          />
          <div className="flex justify-between text-xs text-(--text-muted)">
            <span>۸</span>
            <span>۶۴</span>
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-medium text-(--text-primary)">نوع کاراکترها</label>
          <div className="grid grid-cols-2 gap-2">
            {Object.keys(CHARSETS).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={selectedCharsets.includes(key as CharsetKey)}
                onClick={() => toggleCharset(key as CharsetKey)}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  selectedCharsets.includes(key as CharsetKey)
                    ? 'bg-primary text-(--text-inverted)'
                    : 'bg-(--surface-2) text-(--text-secondary) hover:bg-(--surface-3)'
                }`}
              >
                {key === 'uppercase' && 'حروف بزرگ'}
                {key === 'lowercase' && 'حروف کوچک'}
                {key === 'numbers' && 'اعداد'}
                {key === 'symbols' && 'نمادها'}
                {key === 'persian' && 'فارسی'}
              </button>
            ))}
          </div>
        </div>

        <p className="text-sm text-(--text-muted)" role="status">
          {selectedCharsets.length
            ? 'از هر گروه انتخابی دست‌کم یک نویسه در رمز قرار می‌گیرد. پس از تغییر تنظیمات دوباره رمز بسازید.'
            : 'حداقل یک گروه انتخاب کنید.'}
        </p>
        {failed ? (
          <p role="alert" className="text-danger">
            ساخت رمز امن ممکن نشد. دوباره تلاش کنید.
          </p>
        ) : null}
        <Button onClick={generate} fullWidth disabled={!selectedCharsets.length}>
          تولید رمز عبور
        </Button>
      </Card>

      {password ? (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-(--text-primary)">رمز عبور تولید شده</h2>
            <CopyResultButton value={password} />
          </div>
          <div
            dir="ltr"
            className="p-4 bg-(--surface-2) rounded-lg font-mono text-sm break-all text-(--text-primary) select-all"
          >
            {password}
          </div>
          {strength ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-(--text-muted)">قدرت:</span>
              <span className={`text-sm font-bold ${strength.color}`}>{strength.label}</span>
              <div className="flex-1 bg-(--surface-2) rounded-full h-2">
                <div
                  className="h-2 rounded-full transition-all"
                  style={{
                    width: `${(strength.score / 7) * 100}%`,
                    backgroundColor: (() => {
                      if (strength.score <= 2) {
                        return '#ef4444';
                      }
                      if (strength.score <= 4) {
                        return '#eab308';
                      }
                      return '#22c55e';
                    })(),
                  }}
                />
              </div>
            </div>
          ) : null}
          <p className="text-xs text-(--text-muted)">{password.length} کاراکتر</p>
        </Card>
      ) : null}
    </div>
  );
}
