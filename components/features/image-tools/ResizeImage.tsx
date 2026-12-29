'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Card, Button } from '@/components/ui';

import EditorInput from '@/features/image-tools/components/EditorInput';
import { useImageEditor } from '@/features/image-tools/hooks/useImageEditor';
import ImageSizeChange from '@/features/image-tools/components/ImageSizeChange';
import { formatBytesFa as formatBytes } from '@/features/image-tools/utils/format';

type OutputFormat = 'image/png' | 'image/jpeg' | 'image/webp';
type FormatOption = { value: OutputFormat; label: string };

const FORMATS: FormatOption[] = [
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/png', label: 'PNG' },
  { value: 'image/webp', label: 'WebP' },
];

const MAX_DIMENSION = 4096;

function fitDimensions(width: number, height: number) {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export default function ResizeImagePage() {
  const editor = useImageEditor();
  const { source, result, busy, invalidate, download } = editor;
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [lockRatio, setLockRatio] = useState(true);
  const [format, setFormat] = useState<OutputFormat>('image/jpeg');
  const [quality, setQuality] = useState(85);
  const [adjusted, setAdjusted] = useState(false);
  const originalUrl = source?.url;
  const originalSize = source?.file.size ?? 0;
  const resultSize = result?.size ?? 0;
  function onReady(img: HTMLImageElement) {
    const initial = fitDimensions(img.naturalWidth, img.naturalHeight);
    setAdjusted(initial.width !== img.naturalWidth || initial.height !== img.naturalHeight);
    setWidth(initial.width);
    setHeight(initial.height);
  }
  function changeDimension(axis: 'width' | 'height', value: number) {
    const img = source?.image;
    if (!img) {
      return;
    }
    invalidate();
    const pixels = Number.isFinite(value)
      ? Math.max(1, Math.min(MAX_DIMENSION, Math.round(value)))
      : 1;
    const ratio = img.naturalWidth / img.naturalHeight;
    const next =
      axis === 'width'
        ? fitDimensions(pixels, lockRatio ? pixels / ratio : height)
        : fitDimensions(lockRatio ? pixels * ratio : width, pixels);
    setAdjusted(next[axis] !== value);
    setWidth(next.width);
    setHeight(next.height);
  }
  const resize = () =>
    editor.render({
      name: `resized-${width}x${height}`,
      type: format,
      width,
      height,
      quality: quality / 100,
      draw(ctx, img) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (format === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
      },
    });

  return (
    <div className="space-y-6">
      <section className="section-surface p-6 md:p-10">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold text-(--text-primary) md:text-4xl">
            تغییر اندازه تصویر
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-(--text-muted) md:text-base">
            تصویر را در مرورگر انتخاب کنید، عرض و ارتفاع خروجی را تنظیم کنید و فایل نهایی را بدون
            ارسال به سرور دانلود کنید. در JPG بخش‌های شفاف سفید می‌شوند. برای حفظ شفافیت از PNG یا
            WebP استفاده کنید.
          </p>
        </div>
      </section>

      <Card className="p-6 space-y-4">
        <EditorInput editor={editor} onReady={onReady} />
        {originalUrl && adjusted ? (
          <p role="alert" className="text-sm text-(--text-primary)">
            برای رعایت محدودهٔ ۱ تا ۴۰۹۶ پیکسل در هر ضلع، ابعاد خروجی به{' '}
            <bdi dir="ltr">
              {width}×{height}
            </bdi>{' '}
            پیکسل تنظیم شد.
          </p>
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
                  autoComplete="off"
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
                  autoComplete="off"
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
                <div className="flex flex-wrap gap-1 mt-1">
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
                  autoComplete="off"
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
                onClick={() => {
                  invalidate();
                  setLockRatio(!lockRatio);
                }}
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
                  <span>
                    <ImageSizeChange original={originalSize} compressed={resultSize} />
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
