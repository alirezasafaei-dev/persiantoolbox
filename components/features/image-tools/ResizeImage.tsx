'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import Image from 'next/image';
import { Card, Button } from '@/components/ui';

type OutputFormat = 'image/png' | 'image/jpeg' | 'image/webp';
type FormatOption = { value: OutputFormat; label: string; ext: string };

const FORMATS: FormatOption[] = [
  { value: 'image/jpeg', label: 'JPG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
];

const MAX_DIMENSION = 4096;

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type Result = { url: string; filename: string; size: number };

function fitDimensions(width: number, height: number) {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function releaseImage(image: HTMLImageElement | null) {
  if (image) {
    image.onload = null;
    image.onerror = null;
    URL.revokeObjectURL(image.src);
  }
}

export default function ResizeImagePage() {
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [lockRatio, setLockRatio] = useState(true);
  const [busy, setBusy] = useState(false);
  const [originalSize, setOriginalSize] = useState(0);
  const resultSize = result?.size ?? 0;
  const [format, setFormat] = useState<OutputFormat>('image/jpeg');
  const [quality, setQuality] = useState(85);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const revision = useRef(0);

  useEffect(
    () => () => {
      revision.current++;
      releaseImage(imgRef.current);
    },
    [],
  );

  useEffect(
    () => () => {
      if (result) {
        URL.revokeObjectURL(result.url);
      }
    },
    [result],
  );

  // Canvas encoding can finish after the user edits a setting or replaces the image.
  const invalidate = useCallback(() => {
    revision.current++;
    setResult(null);
    setBusy(false);
    setError(null);
  }, []);

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) {
        return;
      }
      invalidate();
      releaseImage(imgRef.current);
      imgRef.current = null;
      setOriginalUrl(null);
      if (!file.type.startsWith('image/')) {
        setError('لطفاً یک فایل تصویری انتخاب کنید');
        return;
      }
      const img = new window.Image();
      imgRef.current = img;
      const fail = () => {
        if (imgRef.current !== img) {
          return;
        }
        releaseImage(img);
        imgRef.current = null;
        setError('تصویر خوانده نشد. فایل دیگری انتخاب کنید.');
      };
      img.onerror = fail;
      img.onload = () => {
        if (imgRef.current !== img) {
          return;
        }
        if (!img.naturalWidth || !img.naturalHeight) {
          fail();
          return;
        }
        const initial = fitDimensions(img.naturalWidth, img.naturalHeight);
        setWidth(initial.width);
        setHeight(initial.height);
        setOriginalSize(file.size);
        setOriginalUrl(img.src);
      };
      img.src = URL.createObjectURL(file);
    },
    [invalidate],
  );

  function changeDimension(axis: 'width' | 'height', value: number) {
    const img = imgRef.current;
    if (!img) {
      return;
    }
    invalidate();
    const pixels = Math.max(1, Math.min(MAX_DIMENSION, Math.round(value)));
    const ratio = img.naturalWidth / img.naturalHeight;
    const next =
      axis === 'width'
        ? fitDimensions(pixels, lockRatio ? pixels / ratio : height)
        : fitDimensions(lockRatio ? pixels * ratio : width, pixels);
    setWidth(next.width);
    setHeight(next.height);
  }

  const resize = () => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas || !originalUrl || busy) {
      return;
    }
    invalidate();
    const current = revision.current;
    const option = FORMATS.find((item) => item.value === format);
    if (!option) {
      return;
    }
    setBusy(true);
    try {
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setError('مرورگر شما از Canvas پشتیبانی نمی‌کند');
        setBusy(false);
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (revision.current !== current) {
            return;
          }
          setBusy(false);
          if (!blob?.size || blob.type !== format) {
            setError('ساخت تصویر با این فرمت ممکن نشد. فرمت دیگری را انتخاب کنید.');
            return;
          }
          setResult({
            url: URL.createObjectURL(blob),
            filename: `resized-${width}x${height}.${option.ext}`,
            size: blob.size,
          });
        },
        format,
        format === 'image/png' ? undefined : quality / 100,
      );
    } catch {
      setError('پردازش تصویر انجام نشد. اندازهٔ کوچک‌تری انتخاب کنید.');
      setBusy(false);
    }
  };

  function download() {
    if (result) {
      const a = document.createElement('a');
      a.href = result.url;
      a.download = result.filename;
      a.click();
    }
  }

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden" />

      <section className="section-surface p-6 md:p-10">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold text-(--text-primary) md:text-4xl">
            تغییر اندازه تصویر
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-(--text-muted) md:text-base">
            تصویر را در مرورگر انتخاب کنید، عرض و ارتفاع خروجی را تنظیم کنید و فایل نهایی را بدون
            ارسال به سرور دانلود کنید.
          </p>
        </div>
      </section>

      <Card className="p-6 space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = '';
          }}
          aria-label="انتخاب تصویر"
        />
        <Button onClick={() => fileInputRef.current?.click()} fullWidth>
          {originalUrl ? 'انتخاب تصویر جدید' : 'انتخاب تصویر'}
        </Button>

        {error ? (
          <div
            role="alert"
            className="p-3 bg-[rgb(var(--color-danger-rgb)/0.1)] rounded-lg text-sm text-danger"
          >
            {error}
          </div>
        ) : null}

        {originalUrl ? (
          <div className="space-y-4">
            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
              <div>
                <label htmlFor="resize-width" className="text-xs text-(--text-muted)">
                  عرض
                </label>
                <input
                  id="resize-width"
                  type="number"
                  min="1"
                  max={MAX_DIMENSION}
                  value={width}
                  onChange={(e) => changeDimension('width', Number(e.target.value))}
                  className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
                  aria-label="عرض تصویر"
                />
              </div>
              <div>
                <label htmlFor="resize-height" className="text-xs text-(--text-muted)">
                  ارتفاع
                </label>
                <input
                  id="resize-height"
                  type="number"
                  min="1"
                  max={MAX_DIMENSION}
                  value={height}
                  onChange={(e) => changeDimension('height', Number(e.target.value))}
                  className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
                  aria-label="ارتفاع تصویر"
                />
              </div>
              <div>
                <label className="text-xs text-(--text-muted)">فرمت</label>
                <div className="flex gap-1 mt-1">
                  {FORMATS.map((f) => (
                    <button
                      type="button"
                      key={f.value}
                      aria-pressed={format === f.value}
                      onClick={() => {
                        if (format !== f.value) {
                          invalidate();
                          setFormat(f.value);
                        }
                      }}
                      className={`flex-1 px-2 py-2 rounded text-xs font-semibold transition-all ${
                        format === f.value
                          ? 'bg-primary text-(--text-inverted)'
                          : 'bg-(--surface-2) text-(--text-secondary)'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-(--text-muted)">
                  کیفیت: {format === 'image/png' ? '---' : `${quality}%`}
                </label>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={quality}
                  onChange={(e) => {
                    invalidate();
                    setQuality(Number(e.target.value));
                  }}
                  disabled={format === 'image/png'}
                  className="w-full mt-1"
                  aria-label="کیفیت خروجی"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLockRatio(!lockRatio)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${lockRatio ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-2) text-(--text-secondary) border border-(--border-light)'}`}
                aria-label="حفظ نسبت تصویر"
                aria-pressed={lockRatio}
              >
                {lockRatio ? '🔒' : '🔓'}
              </button>
              <Button onClick={resize} disabled={busy} className="flex-1">
                {busy ? 'در حال پردازش...' : 'تغییر اندازه'}
              </Button>
            </div>

            {originalSize > 0 && (
              <div className="flex flex-wrap gap-4 text-xs text-(--text-muted)">
                <span>
                  اصلی: <bdi dir="ltr">{formatBytes(originalSize)}</bdi>
                </span>
                {resultSize > 0 && (
                  <span>
                    خروجی: <bdi dir="ltr">{formatBytes(resultSize)}</bdi>
                  </span>
                )}
                {resultSize > 0 && (
                  <span className={resultSize < originalSize ? 'text-green-600' : 'text-red-500'}>
                    {resultSize < originalSize
                      ? `صرفه‌جویی ${((1 - resultSize / originalSize) * 100).toFixed(0)}%`
                      : `حجم افزایش ${((resultSize / originalSize - 1) * 100).toFixed(0)}%`}
                  </span>
                )}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="text-xs text-(--text-muted)">اصلی</div>
                <div className="relative rounded-lg border border-(--border-light) overflow-hidden">
                  <Image
                    src={originalUrl}
                    alt="تصویر اصلی"
                    width={400}
                    height={300}
                    className="w-full h-auto"
                    unoptimized
                    loading="eager"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs text-(--text-muted)">
                  خروجی (
                  <bdi dir="ltr">
                    {width}×{height}
                  </bdi>
                  )
                </div>
                <div className="relative rounded-lg border border-(--border-light) overflow-hidden bg-(--bg-subtle)">
                  {result ? (
                    <Image
                      src={result.url}
                      alt="تصویر خروجی"
                      width={width}
                      height={height}
                      className="w-full h-auto"
                      unoptimized
                    />
                  ) : (
                    <div className="flex items-center justify-center h-48 text-sm text-(--text-muted)">
                      روی تغییر اندازه کلیک کنید
                    </div>
                  )}
                </div>
              </div>
            </div>

            {result ? (
              <Button onClick={download} fullWidth>
                دانلود تصویر
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
