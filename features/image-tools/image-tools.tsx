'use client';

import { useEffect, useRef, useState } from 'react';
import { getCategoryLinks } from '@/lib/category-catalog';
import Image from 'next/image';
import { AsyncState, Button, Card, EmptyState, ProgressBar } from '@/components/ui';
import PageHero from '@/shared/ui/PageHero';
import { formatBytesFa, formatPercentFa } from './utils/format';
import { formatNumberFa } from '@/shared/utils/numbers';
import ClientReadyForm from '@/components/ui/ClientReadyForm';
import {
  completedTotals,
  compressedFile,
  parseMaxDimension,
  resolveOutputType,
} from './utils/compression';
import SizeChange from './components/ImageSizeChange';
import ImageDropzone from './components/ImageDropzone';
import { useImageToolsWorker } from './hooks/useImageToolsWorker';
import { imageCompression } from '@/lib/navigation';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';
import type {
  CompressionSettings,
  ImageCompressionPreset,
  ImageOutputFormat,
  ImageQueueItem,
} from './types/image-tools';

const editorIcons: Record<string, string> = {
  'image-format-converter': '🔄',
  'image-background-remover': '✂️',
  'rotate-image': '↩️',
  'resize-image': '📐',
  'text-on-image': '✍️',
  'persian-ocr': '🔍',
};
const imageLinks = getCategoryLinks('image-tools').map(({ id, title, description, path }) => ({
  href: path,
  icon: editorIcons[id] ?? '🖼️',
  label: `شروع ${title}`,
  title: id === 'persian-ocr' ? 'استخراج متن از عکس (OCR)' : title,
  description:
    id === 'persian-ocr' ? 'خواندن متن فارسی و انگلیسی در مرورگر و بازبینی نتیجه' : description,
}));

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_FILES = 8;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const QUALITY_MIN = 0.4;
const QUALITY_MAX = 0.95;

const PRESETS: ImageCompressionPreset[] = [
  {
    id: 'smart',
    label: 'متعادل',
    description: 'تعادل بین کیفیت و حجم برای استفاده روزمره',
    outputFormat: 'auto',
    quality: 0.78,
    maxDimension: 2200,
  },
  {
    id: 'hires',
    label: 'کیفیت بالا',
    description: 'مناسب چاپ و آرشیو با افت محسوس کم',
    outputFormat: 'image/jpeg',
    quality: 0.9,
    maxDimension: 0,
  },
  {
    id: 'compact',
    label: 'حداکثر فشرده',
    description: 'کمترین حجم برای اشتراک‌گذاری سریع',
    outputFormat: 'image/webp',
    quality: 0.6,
    maxDimension: 1600,
  },
];

const createId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const createQueueItem = (file: File): ImageQueueItem => ({
  id: createId(),
  file,
  originalUrl: URL.createObjectURL(file),
  originalSize: file.size,
  progress: 0,
  status: 'idle',
});

function release(item: ImageQueueItem) {
  URL.revokeObjectURL(item.originalUrl);
  if (item.result) {
    URL.revokeObjectURL(item.result.url);
  }
}

function discardResult(item: ImageQueueItem): ImageQueueItem {
  const { result, error, ...rest } = item;
  void error;
  if (result) {
    URL.revokeObjectURL(result.url);
  }
  return { ...rest, progress: 0, status: 'idle' };
}

export default function ImageToolsPage() {
  const [items, setItems] = useState<ImageQueueItem[]>([]);
  const itemsRef = useRef<ImageQueueItem[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const waiting = useRef<Array<() => Promise<void>>>([]);
  const active = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState<CompressionSettings>({
    outputFormat: 'auto',
    quality: 0.8,
    maxDimension: 0,
    backgroundColor: '#ffffff',
  });
  const [maxDimensionInput, setMaxDimensionInput] = useState('');
  const { compress, mode } = useImageToolsWorker();

  const publish = (next: ImageQueueItem[]) => {
    itemsRef.current = next;
    setItems(next);
  };
  const updateItem = (id: string, update: (item: ImageQueueItem) => ImageQueueItem) => {
    const current = itemsRef.current;
    if (current.some((item) => item.id === id)) {
      publish(current.map((item) => (item.id === id ? update(item) : item)));
    }
  };
  useEffect(
    () => () => {
      revision.current++;
      waiting.current = [];
      itemsRef.current.forEach(release);
      itemsRef.current = [];
    },
    [],
  );

  const hasItems = items.length > 0;
  const hasProcessing = items.some((item) => item.status === 'processing');
  const canAddMore = items.length < MAX_FILES;
  const totals = completedTotals(items);
  const pngOnly =
    settings.outputFormat === 'image/png' ||
    (settings.outputFormat === 'auto' &&
      hasItems &&
      items.every((i) => i.file.type === 'image/png'));
  const invalidDimension = parseMaxDimension(maxDimensionInput) === null;
  const invalidColor = !/^#[a-f0-9]{6}$/i.test(settings.backgroundColor);
  const invalidSettings =
    invalidDimension || (settings.outputFormat === 'image/jpeg' && invalidColor);

  const changeSettings = (next: Partial<CompressionSettings>) => {
    revision.current++;
    waiting.current = [];
    publish(itemsRef.current.map(discardResult));
    setSettings((prev) => ({ ...prev, ...next }));
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files?.length) {
      return;
    }
    const next = [...itemsRef.current];
    const errors: string[] = [];
    const added: ImageQueueItem[] = [];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_FILES) {
        errors.push(`حداکثر ${MAX_FILES} تصویر قابل انتخاب است.`);
        break;
      }
      if (!ACCEPTED_TYPES.includes(file.type)) {
        errors.push(`${file.name}: فرمت فایل پشتیبانی نمی‌شود.`);
      } else if (file.size > MAX_FILE_SIZE) {
        errors.push(`${file.name}: حجم بیش از ۲۰ مگابایت است.`);
      } else {
        const item = createQueueItem(file);
        next.push(item);
        added.push(item);
      }
    }
    setNotice(errors.slice(0, 2).join(' | ') || null);
    publish(next);
    for (const item of added) {
      const img = new window.Image();
      img.onload = () =>
        updateItem(item.id, (entry) => ({
          ...entry,
          originalDimensions: { width: img.naturalWidth, height: img.naturalHeight },
        }));
      img.src = item.originalUrl;
    }
  };

  const clearSelection = () => {
    if (picker.current) {
      picker.current.value = '';
    }
  };

  const resetQueue = () => {
    clearSelection();
    revision.current++;
    waiting.current = [];
    itemsRef.current.forEach(release);
    publish([]);
    setNotice(null);
  };
  const removeItem = (id: string) => {
    const entry = itemsRef.current.find((item) => item.id === id);
    if (entry) {
      clearSelection();
      release(entry);
    }
    publish(itemsRef.current.filter((item) => item.id !== id));
  };

  // Even an encoder that cannot be interrupted consumes a slot until it settles.
  const drain = () => {
    while (active.current < 3 && waiting.current.length) {
      const run = waiting.current.shift();
      if (!run) {
        break;
      }
      active.current++;
      void run().finally(() => {
        active.current--;
        drain();
      });
    }
  };

  const runCompression = async (
    item: ImageQueueItem,
    snapshot: CompressionSettings,
    version: number,
  ) => {
    const current = () =>
      version === revision.current && itemsRef.current.some((entry) => entry.id === item.id);
    if (!current()) {
      return;
    }
    try {
      const buffer = await item.file.arrayBuffer();
      if (!current()) {
        return;
      }
      const edge = snapshot.maxDimension;
      const outputType = resolveOutputType(item.file.type, snapshot.outputFormat);
      const encoded = await compress(
        {
          buffer,
          mimeType: item.file.type,
          outputType,
          quality: snapshot.quality,
          ...(edge ? { maxWidth: edge, maxHeight: edge } : {}),
          ...(outputType === 'image/jpeg' ? { backgroundColor: snapshot.backgroundColor } : {}),
        },
        (value) => {
          if (current()) {
            updateItem(item.id, (entry) => ({ ...entry, progress: Math.round(value * 100) }));
          }
        },
      );
      if (!current()) {
        return;
      }
      const blob = compressedFile(
        item.file,
        encoded.originalDimensions,
        encoded,
        snapshot.outputFormat,
      );
      const result = {
        blob,
        url: URL.createObjectURL(blob),
        size: blob.size,
        width: encoded.width,
        height: encoded.height,
        mimeType: blob.type,
      };
      updateItem(item.id, (entry) => ({ ...entry, status: 'done', progress: 100, result }));
    } catch (error) {
      if (!current()) {
        return;
      }
      const message =
        error instanceof Error && !(error instanceof DOMException)
          ? error.message
          : 'خواندن تصویر ممکن نشد. فایل را دوباره انتخاب کنید.';
      updateItem(item.id, (entry) => ({ ...entry, status: 'error', error: message }));
    }
  };

  const start = (id?: string) => {
    if (invalidSettings || itemsRef.current.some((item) => item.status === 'processing')) {
      return;
    }
    const version = revision.current;
    const snapshot = settings;
    publish(
      itemsRef.current.map((item) => {
        if (id && item.id !== id) {
          return item;
        }
        waiting.current.push(() => runCompression(item, snapshot, version));
        return { ...discardResult(item), status: 'processing' };
      }),
    );
    drain();
  };
  const applyPreset = (preset: ImageCompressionPreset) => {
    changeSettings({
      outputFormat: preset.outputFormat,
      quality: preset.quality,
      maxDimension: preset.maxDimension,
    });
    setMaxDimensionInput(preset.maxDimension ? String(preset.maxDimension) : '');
  };
  const updateMaxDimension = (value: string) => {
    setMaxDimensionInput(value);
    changeSettings({ maxDimension: parseMaxDimension(value) ?? 0 });
  };
  return (
    <div className="space-y-8">
      <PageHero
        title="ابزارهای تصویر"
        description="فشرده‌سازی، تبدیل فرمت و ویرایش فایل روی دستگاه شما انجام می‌شود. تصویرساز آنلاین برای ارسال توضیح به سرویس بیرونی از شما اجازه می‌گیرد."
        gradient="info"
      />

      <section className="space-y-4" aria-label="ابزارهای تصویر">
        <h2 className="text-xl font-black text-(--text-primary)">ابزارهای تصویر</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: imageCompression.title,
              description: imageCompression.description,
              icon: '🗜️',
              href: imageCompression.anchor,
              label: 'رفتن به بخش فشرده‌سازی تصویر',
            },
            ...imageLinks,
          ].map((tool) => (
            <a
              key={tool.title}
              href={tool.href}
              aria-label={tool.label}
              className="group block rounded-lg border border-(--border-light) bg-(--surface-1)/92 backdrop-blur-sm p-5 transition-all duration-(--motion-medium) hover:shadow-strong hover:-translate-y-1 hover:border-primary"
            >
              <div
                className="text-3xl mb-3 transition-transform duration-(--motion-fast) group-hover:scale-110"
                aria-hidden="true"
              >
                {tool.icon}
              </div>
              <h3 className="text-lg font-bold text-(--text-primary) group-hover:text-primary transition-colors duration-(--motion-fast)">
                {tool.title}
              </h3>
              <p className="mt-1 text-sm text-(--text-muted)">{tool.description}</p>
              <div className="mt-3 text-sm font-semibold text-primary">
                شروع کنید
                <span className="me-1" aria-hidden="true">
                  ←
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section
        id="compress"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4"
        aria-label="فشرده‌سازی تصویر"
      >
        <h2 className="text-xl font-black text-(--text-primary)">فشرده‌سازی تصویر</h2>
        <p className="text-sm text-(--text-muted)">
          پردازش {mode === 'worker' ? 'سریع با Web Worker' : 'ایمن روی مرورگر'} · حداکثر {MAX_FILES}{' '}
          تصویر همزمان · خروجی WebP، JPG، PNG
        </p>
      </section>

      <ClientReadyForm className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="space-y-6">
          <ImageDropzone
            inputRef={picker}
            onFilesSelected={handleFilesSelected}
            acceptedTypes={ACCEPTED_TYPES}
            disabled={!canAddMore || hasProcessing}
            maxFiles={MAX_FILES}
          />

          {notice ? (
            <AsyncState variant="error" title="خطا در انتخاب فایل" description={notice} icon="⚠️" />
          ) : null}

          {hasItems ? (
            <Card className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-(--text-primary)">خلاصه پردازش</h2>
                  <p className="text-sm text-(--text-muted)">
                    فقط فایل‌های پردازش‌شده در مقایسه می‌آیند. {formatNumberFa(totals.count)} از{' '}
                    {formatNumberFa(items.length)} فایل
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" variant="secondary" onClick={resetQueue}>
                    پاک کردن همه
                  </Button>
                  <Button
                    type="button"
                    onClick={() => start()}
                    disabled={hasProcessing || invalidSettings}
                  >
                    {hasProcessing ? 'در حال پردازش...' : 'پردازش همه'}
                  </Button>
                </div>
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
                  <div className="text-xs text-(--text-muted)">حجم اولیه</div>
                  <div className="mt-2 text-lg font-semibold text-(--text-primary)">
                    {totals.count ? formatBytesFa(totals.original) : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
                  <div className="text-xs text-(--text-muted)">حجم خروجی</div>
                  <div className="mt-2 text-lg font-semibold text-(--text-primary)">
                    {totals.compressed > 0 ? formatBytesFa(totals.compressed) : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-4">
                  <div className="text-xs text-(--text-muted)">تغییر حجم</div>
                  <div className="mt-2 text-lg font-semibold text-(--text-primary)">
                    <SizeChange original={totals.original} compressed={totals.compressed} />
                  </div>
                </div>
              </div>
            </Card>
          ) : null}

          <div className="space-y-4">
            {!hasItems ? (
              <EmptyState
                icon="🖼️"
                title="هنوز تصویری اضافه نشده است"
                description="برای شروع، تصویرها را از بخش بالا انتخاب کنید یا فایل‌ها را بکشید و رها کنید."
              />
            ) : (
              items.map((item) => {
                const outputMimeType =
                  item.result?.mimeType ?? resolveOutputType(item.file.type, settings.outputFormat);
                const outputExtension =
                  outputMimeType === 'image/jpeg' ? 'jpg' : outputMimeType.split('/')[1];
                const originalKept = item.result?.blob === item.file;

                return (
                  <Card
                    key={item.id}
                    className="min-w-0 p-4 sm:p-6 space-y-4 [overflow-wrap:anywhere]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-(--text-primary)">
                          {item.file.name}
                        </h3>
                        <p className="text-sm text-(--text-muted)">
                          {formatBytesFa(item.originalSize)} ·{' '}
                          {item.file.type.replace('image/', '').toUpperCase()}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => removeItem(item.id)}
                        >
                          حذف
                        </Button>
                        <Button
                          type="button"
                          onClick={() => start(item.id)}
                          disabled={hasProcessing || invalidSettings}
                        >
                          {item.status === 'processing' ? 'در حال پردازش...' : 'پردازش'}
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <div className="text-xs text-(--text-muted) mb-2">تصویر اصلی</div>
                        <Image
                          src={item.originalUrl}
                          alt={`تصویر اصلی ${item.file.name}`}
                          width={item.originalDimensions?.width ?? 1200}
                          height={item.originalDimensions?.height ?? 900}
                          className="w-full h-auto rounded-lg border border-(--border-light)"
                          sizes="100vw"
                          unoptimized
                        />
                        {item.originalDimensions ? (
                          <div className="mt-2 text-xs text-(--text-muted)">
                            ابعاد:{' '}
                            <bdi dir="ltr" className="whitespace-nowrap">
                              {formatNumberFa(item.originalDimensions.width)}×
                              {formatNumberFa(item.originalDimensions.height)}
                            </bdi>
                          </div>
                        ) : null}
                      </div>
                      <div>
                        <div className="text-xs text-(--text-muted) mb-2">خروجی</div>
                        {item.result ? (
                          <Image
                            src={item.result.url}
                            alt={`تصویر خروجی ${item.file.name}`}
                            width={item.result.width ?? 1200}
                            height={item.result.height ?? 900}
                            className="w-full h-auto rounded-lg border border-(--border-light)"
                            sizes="100vw"
                            unoptimized
                          />
                        ) : (
                          <div className="flex items-center justify-center h-48 rounded-lg border border-dashed border-(--border-light) text-sm text-(--text-muted)">
                            هنوز خروجی تولید نشده است
                          </div>
                        )}
                        {item.result ? (
                          <div className="mt-2 text-xs text-(--text-muted)">
                            {formatBytesFa(item.result.size)} ·{' '}
                            <SizeChange
                              original={item.originalSize}
                              compressed={item.result.size}
                            />
                            <span className="mx-2">|</span>
                            ابعاد:{' '}
                            <bdi dir="ltr" className="whitespace-nowrap">
                              {formatNumberFa(item.result.width)}×
                              {formatNumberFa(item.result.height)}
                            </bdi>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {originalKept ? (
                      <p className="text-sm text-(--text-secondary)">
                        فایل اصلی بزرگ‌تر از خروجی جدید نبود. همان فایل اصلی با فراداده و حرکت
                        احتمالی آن برای دانلود آماده است.
                      </p>
                    ) : null}
                    {item.status === 'processing' && (
                      <div className="space-y-2">
                        <ProgressBar value={item.progress} label={`پیشرفت ${item.file.name}`} />
                        <div className="text-xs text-(--text-muted)">
                          {formatPercentFa(item.progress, 0)}
                        </div>
                      </div>
                    )}

                    {item.error ? (
                      <AsyncState
                        variant="error"
                        title="خطا در فشرده‌سازی"
                        description={item.error}
                      />
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-(--text-muted)">
                      <div>
                        {item.result ? 'فرمت خروجی' : 'فرمت پیشنهادی'}{' '}
                        {outputMimeType.replace('image/', '').toUpperCase()}
                        {!originalKept && outputMimeType !== 'image/png' ? (
                          <> · کیفیت انتخابی {formatPercentFa(settings.quality * 100, 0)}</>
                        ) : null}
                      </div>
                      {item.result ? (
                        <a
                          className="font-semibold underline"
                          href={item.result.url}
                          download={`${originalKept ? 'original' : 'compressed'}-${item.file.name.replace(/\.[^.]*$/, '').replace(/\s+/g, '-')}.${outputExtension}`}
                          onClick={() =>
                            void recordHistory({
                              tool: 'image-compress',
                              inputSummary: `تصویر ${formatBytesFa(item.originalSize)}`,
                              outputSummary: `دانلود فایل با حجم ${formatBytesFa(
                                item.result?.size ?? 0,
                              )}`,
                            })
                          }
                        >
                          دانلود فایل
                        </a>
                      ) : null}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        <Card className="p-6 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-(--text-primary)">تنظیمات فشرده‌سازی</h2>
            <p className="text-sm text-(--text-muted)">تنظیمات را برای تمام تصاویر اعمال کنید.</p>
          </div>

          <div className="space-y-3">
            <div className="text-sm font-semibold text-(--text-primary)">پیش‌تنظیم‌ها</div>
            <div className="grid gap-3">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="rounded-lg border border-(--border-light) px-4 py-3 text-start transition-all hover:border-primary hover:bg-(--surface-2)"
                  onClick={() => applyPreset(preset)}
                >
                  <div className="text-sm font-semibold text-(--text-primary)">{preset.label}</div>
                  <div className="text-xs text-(--text-muted)">{preset.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="image-output-format"
                className="text-sm font-semibold text-(--text-primary)"
              >
                فرمت خروجی
              </label>
              <select
                id="image-output-format"
                className="input-field"
                autoComplete="off"
                value={settings.outputFormat}
                onChange={(event) =>
                  changeSettings({ outputFormat: event.target.value as ImageOutputFormat })
                }
              >
                <option value="auto">خودکار (پیشنهادی)</option>
                <option value="image/webp">WebP</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="image-quality"
                className="text-sm font-semibold text-(--text-primary)"
              >
                کیفیت خروجی
              </label>
              <input
                id="image-quality"
                autoComplete="off"
                type="range"
                min={QUALITY_MIN}
                max={QUALITY_MAX}
                step={0.05}
                value={settings.quality}
                disabled={pngOnly}
                onChange={(event) => changeSettings({ quality: Number(event.target.value) })}
              />
              <div className="text-xs text-(--text-muted)">
                {pngOnly ? (
                  'تنظیم کیفیت برای PNG کاربرد ندارد.'
                ) : (
                  <>کیفیت انتخابی {formatPercentFa(settings.quality * 100, 0)} برای JPG و WebP</>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="image-max-dimension"
                className="text-sm font-semibold text-(--text-primary)"
              >
                حداکثر ضلع (اختیاری)
              </label>
              <input
                id="image-max-dimension"
                type="text"
                inputMode="numeric"
                className="input-field"
                value={maxDimensionInput}
                autoComplete="off"
                aria-invalid={invalidDimension}
                aria-describedby="image-dimension-help"
                placeholder="مثال: ۲۰۰۰"
                onChange={(event) => updateMaxDimension(event.target.value)}
              />
              <div id="image-dimension-help" className="text-xs text-(--text-muted)">
                {invalidDimension ? (
                  <span role="alert">حداکثر ضلع را به صورت عدد صحیح غیرمنفی وارد کنید.</span>
                ) : (
                  'صفر یا خالی یعنی بدون تغییر اندازه.'
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="image-bg-color"
                className="text-sm font-semibold text-(--text-primary)"
              >
                پس‌زمینه JPG (برای تصاویر شفاف)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="image-bg-color"
                  type="color"
                  value={invalidColor ? '#ffffff' : settings.backgroundColor}
                  onChange={(event) => changeSettings({ backgroundColor: event.target.value })}
                  className="h-10 w-16 rounded-lg border border-(--border-light)"
                />
                <input
                  type="text"
                  value={settings.backgroundColor}
                  aria-label="مقدار رنگ پس‌زمینه JPG"
                  autoComplete="off"
                  aria-invalid={invalidColor}
                  dir="ltr"
                  onChange={(event) => changeSettings({ backgroundColor: event.target.value })}
                  className="input-field min-w-0"
                />
              </div>
              {invalidColor ? (
                <span role="alert" className="text-sm text-(--text-primary)">
                  کد رنگ JPG باید مانند <bdi dir="ltr">#ffffff</bdi> باشد.
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg border border-(--border-light) bg-(--surface-1) px-4 py-4 text-sm text-(--text-muted)">
            <p>
              در JPG قسمت‌های شفاف با رنگ انتخابی پر می‌شوند. بازسازی تصویر می‌تواند فرادادهٔ EXIF و
              حرکت را حذف کند. در حالت خودکار اگر ابعاد تغییر نکند و خروجی کوچک‌تر نشود، فایل اصلی
              را دریافت می‌کنید.
            </p>
          </div>
        </Card>
      </ClientReadyForm>

      <RecentHistoryCard title="آخرین عملیات تصویر" toolPrefixes={['image-']} />
    </div>
  );
}
