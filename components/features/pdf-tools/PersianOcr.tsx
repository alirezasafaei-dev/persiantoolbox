'use client';

import { useState, useCallback, useEffect, useRef, type ChangeEvent } from 'react';
import CopyResultButton from '@/shared/ui/CopyResultButton';
import { cleanOcrText, startOcr, type OcrInput } from '@/features/image-tools/ocr';
import { characterCount, tokenizePersian } from '@/lib/persian-writing/segmentation';
import { Card } from '@/components/ui';
import Button from '@/shared/ui/Button';
import { trackAnalyticsEvent, ANALYTICS_EVENTS } from '@/shared/analytics/events';

export default function PersianOcrPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [raw, setRaw] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [language, setLanguage] = useState<OcrInput['language']>('mixed');
  const [layout, setLayout] = useState<OcrInput['layout']>('block');
  const result = showRaw ? raw : cleanOcrText(raw);
  const cancel = useRef<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectionGeneration = useRef(0);

  const invalidate = useCallback(() => {
    cancel.current?.();
    cancel.current = null;
    setRaw('');
    setShowRaw(false);
    setProcessing(false);
    setProgress(0);
    setError(null);
  }, []);

  const selectFile = useCallback(
    (selected?: File) => {
      invalidate();
      const generation = ++selectionGeneration.current;
      setFile(null);
      setPreview(null);
      if (!selected) {
        return;
      }
      if (!selected.type.startsWith('image/')) {
        setError('لطفاً یک فایل تصویری انتخاب کنید');
        return;
      }

      setFile(selected);
      const reader = new FileReader();
      reader.onerror = () => {
        if (generation !== selectionGeneration.current) {
          return;
        }
        invalidate();
        setFile(null);
        setError('خواندن تصویر ممکن نشد. تصویر دیگری انتخاب کنید.');
      };
      reader.onload = () => {
        if (generation === selectionGeneration.current) {
          setPreview(reader.result as string);
        }
      };
      reader.readAsDataURL(selected);
    },
    [invalidate],
  );

  const handleFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      selectFile(selected);
    },
    [selectFile],
  );

  useEffect(() => {
    // Native selection can precede hydration of this server-rendered input.
    const selected = fileInputRef.current?.files?.[0];
    if (selected) {
      selectFile(selected);
    }
    return () => {
      selectionGeneration.current += 1;
      cancel.current?.();
    };
  }, [selectFile]);

  function processOcr() {
    if (!file || processing) {
      return;
    }
    invalidate();
    setProcessing(true);
    const failure = 'پردازش تصویر ممکن نشد. اتصال را بررسی کنید و دوباره تلاش کنید.';
    try {
      cancel.current = startOcr({ file, language, layout }, (message) => {
        if (message.type === 'progress') {
          setProgress(message.progress);
          return;
        }
        cancel.current = null;
        setProcessing(false);
        if (message.type === 'timeout') {
          setError('پردازش بیش از حد طول کشید. با تصویر کوچک‌تر دوباره تلاش کنید.');
        } else if (message.type === 'error') {
          setError(failure);
        } else if (!cleanOcrText(message.text)) {
          setError('متنی از تصویر استخراج نشد. لطفاً تصویر واضح‌تری انتخاب کنید.');
        } else {
          setRaw(message.text);
          trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, {
            tool_id: 'persian-ocr',
            category: 'image',
          });
        }
      });
    } catch {
      setProcessing(false);
      setError(failure);
    }
  }

  const downloadText = useCallback(() => {
    if (!result) {
      return;
    }
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ocr-result.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [result]);

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <h1 className="text-2xl font-bold text-(--text-primary)">
          استخراج متن از عکس آنلاین با OCR فارسی
        </h1>
        <p className="text-sm text-(--text-muted)">
          تصویر حاوی متن فارسی یا انگلیسی را انتخاب کنید؛ متن در مرورگر و بدون آپلود فایل استخراج
          می‌شود.
        </p>

        <div
          className="border-2 border-dashed border-(--border-medium) rounded-lg p-5 wrap-anywhere text-center cursor-pointer hover:border-primary transition-colors"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (fileInputRef.current) {
              fileInputRef.current.value = '';
            }
            selectFile(e.dataTransfer.files[0]);
          }}
          onClick={(e) => {
            if (e.target !== fileInputRef.current) {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          aria-label="انتخاب تصویر برای استخراج متن"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="انتخاب فایل تصویری"
          />
          {preview ? (
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview}
                alt="پیش‌نمایش تصویر"
                className="max-h-48 mx-auto rounded-lg border border-(--border-light)"
              />
              <p className="text-sm text-(--text-muted)">{file?.name}</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-4xl">📷</div>
              <p className="text-sm text-(--text-muted)">تصویر را اینجا رها کنید یا کلیک کنید</p>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm">
            زبان متن
            <select
              className="min-h-11 w-full rounded-lg border border-(--border-medium) bg-(--surface-1) px-2"
              value={language}
              onChange={(e) => {
                invalidate();
                setLanguage(e.target.value as OcrInput['language']);
              }}
            >
              <option value="mixed">فارسی و انگلیسی</option>
              <option value="fas">فقط فارسی</option>
              <option value="eng">فقط انگلیسی</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            چیدمان متن
            <select
              className="min-h-11 w-full rounded-lg border border-(--border-medium) bg-(--surface-1) px-2"
              value={layout}
              onChange={(e) => {
                invalidate();
                setLayout(e.target.value as OcrInput['layout']);
              }}
            >
              <option value="block">متن معمولی</option>
              <option value="line">یک سطر یا یک واژه</option>
            </select>
          </label>
        </div>
        <p className="text-sm text-(--text-muted)">
          برای یک واژهٔ فارسی، «فقط فارسی» و «یک سطر یا یک واژه» را انتخاب کنید. تشخیص ممکن است خطا
          داشته باشد. اعداد و شناسه‌ها را با تصویر تطبیق دهید.
        </p>
        {processing ? (
          <div className="space-y-2" role="status" aria-live="polite">
            <div className="flex justify-between text-sm text-(--text-muted)">
              <span>در حال استخراج متن...</span>
              <span>%{progress}</span>
            </div>
            <div className="w-full bg-(--surface-2) rounded-full h-2">
              <div
                className="bg-primary h-2 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : null}

        {processing ? (
          <Button variant="secondary" onClick={invalidate}>
            لغو پردازش
          </Button>
        ) : null}
        <Button onClick={processOcr} disabled={!file || processing} fullWidth>
          {processing ? 'در حال پردازش...' : 'استخراج متن'}
        </Button>
      </Card>

      {error ? (
        <Card
          className="p-4 border-[rgb(var(--color-danger-rgb)/0.3)] bg-[rgb(var(--color-danger-rgb)/0.1)]"
          role="alert"
        >
          <p className="text-sm text-danger">{error}</p>
        </Card>
      ) : null}

      {result ? (
        <Card className="p-6 space-y-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-(--text-primary)">متن استخراج شده</h3>
            <div className="flex gap-2">
              <CopyResultButton value={result} />
              <Button variant="secondary" onClick={downloadText}>
                دانلود
              </Button>
            </div>
          </div>
          {raw !== cleanOcrText(raw) ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-6 shrink-0 cursor-pointer accent-primary"
                checked={showRaw}
                onChange={(e) => setShowRaw(e.target.checked)}
              />
              نمایش متن خام با فاصله‌ها و نشانه‌های جهت اصلی
            </label>
          ) : null}
          <div className="p-4 bg-(--surface-2) rounded-lg">
            <pre
              dir="auto"
              className="wrap-anywhere whitespace-pre-wrap text-sm text-(--text-primary) font-mono leading-relaxed"
            >
              {result}
            </pre>
          </div>
          <p className="text-xs text-(--text-muted)">
            {tokenizePersian(result).length} کلمه • {characterCount(result)} کاراکتر
          </p>
        </Card>
      ) : null}
    </div>
  );
}
