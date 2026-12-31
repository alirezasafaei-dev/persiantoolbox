'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import {
  createPdfWorkerClient,
  pdfFailureMessage,
  readPdfFile,
  PdfWorkerTaskError,
  type PdfWorkerClient,
} from '@/features/pdf-tools/workerClient';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';

type SelectedFile = {
  file: File;
  id: string;
};

const MAX_FILE_SIZE_MB = 50;
const MAX_TOTAL_SIZE_MB = 200;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TOTAL_SIZE_BYTES = MAX_TOTAL_SIZE_MB * 1024 * 1024;
const WARNING_THRESHOLD_PERCENT = 80;
const fileActionClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-(--border-light) px-2 enabled:cursor-pointer enabled:hover:bg-(--surface-2) focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40';
const moveActionClass = `${fileActionClass} text-xl text-(--text-primary)`;

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} بایت`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`;
}

export default function MergePdfPage() {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const pickerReady = usePdfPickerReady();
  const fileInput = useRef<HTMLInputElement>(null);
  const running = useRef<symbol | null>(null);
  const [error, setError] = useState<
    string | { message: string; index: number; name: string } | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const workerRef = useRef<PdfWorkerClient | null>(null);

  useEffect(() => {
    return () => {
      running.current = null;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const getWorker = () => {
    if (!workerRef.current) {
      workerRef.current = createPdfWorkerClient({ preserveDocument: true });
    }
    return workerRef.current;
  };

  useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  const totalSize = useMemo(() => files.reduce((sum, item) => sum + item.file.size, 0), [files]);

  const invalidate = () => {
    setError(null);
    setDownloadUrl(null);
    setProgress(0);
  };
  const resetPicker = () => {
    if (fileInput.current) {
      fileInput.current.value = '';
    }
  };

  const onSelectFiles = (fileList: FileList | null) => {
    if (running.current !== null || !fileList?.length) {
      return;
    }
    invalidate();

    const next: SelectedFile[] = [];
    const errors: string[] = [];
    Array.from(fileList).forEach((file) => {
      if (file.type !== 'application/pdf') {
        errors.push(`${file.name}: فقط فایل PDF پشتیبانی می‌شود.`);
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`${file.name}: حجم فایل از ${MAX_FILE_SIZE_MB} مگابایت بیشتر است.`);
        return;
      }
      if (!file.size) {
        errors.push(`فایل ${file.name} خالی است.`);
        return;
      }
      const projectedTotal =
        totalSize + next.reduce((sum, item) => sum + item.file.size, 0) + file.size;
      if (projectedTotal > MAX_TOTAL_SIZE_BYTES) {
        errors.push(`حجم کل فایل‌ها از ${MAX_TOTAL_SIZE_MB} مگابایت بیشتر می‌شود.`);
        return;
      }
      next.push({
        file,
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
      });
    });

    if (errors.length > 0) {
      resetPicker();
      setError(errors.slice(0, 3).join(' | '));
    }

    if (next.length === 0) {
      if (errors.length === 0) {
        setError('فقط فایل های PDF قابل انتخاب هستند.');
      }
      return;
    }

    setFiles((prev) => [...prev, ...next]);
  };

  const removeFile = (id: string) => {
    if (running.current) {
      return;
    }
    invalidate();
    resetPicker();
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (running.current !== null || from === to || to < 0 || to >= files.length) {
      return;
    }
    invalidate();
    setFiles((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      if (!item) {
        return prev;
      }
      next.splice(to, 0, item);
      return next;
    });
  };

  const onDragOver = (e: DragEvent, index: number) => {
    e.preventDefault();
    if (running.current !== null || dragIndex === null || dragIndex === index) {
      return;
    }
    move(dragIndex, index);
    setDragIndex(index);
  };

  const onMerge = async () => {
    if (running.current) {
      return;
    }
    invalidate();
    if (files.length < 2) {
      setError('حداقل دو فایل برای ادغام لازم است.');
      return;
    }
    const operation = Symbol();
    running.current = operation;
    setBusy(true);
    setDragIndex(null);
    try {
      const buffers: ArrayBuffer[] = [];
      for (const [index, item] of files.entries()) {
        buffers.push(await readPdfFile(item.file, index));
        if (running.current !== operation) {
          return;
        }
      }
      const result = await getWorker().request({ type: 'merge', files: buffers }, (value) =>
        setProgress(Math.round(value * 100)),
      );
      if (running.current !== operation) {
        return;
      }
      const blob = new Blob([result.buffer], { type: 'application/pdf' });
      setDownloadUrl(URL.createObjectURL(blob));
    } catch (cause) {
      if (running.current !== operation) {
        return;
      }
      const index = cause instanceof PdfWorkerTaskError ? cause.fileIndex : undefined;
      const message = pdfFailureMessage(cause, 'ادغام فایل‌های PDF ممکن نشد. دوباره تلاش کنید.');
      const name = index === undefined ? undefined : files[index]?.file.name;
      setError(index !== undefined && name ? { message, index, name } : message);
    } finally {
      if (running.current === operation) {
        running.current = null;
        setBusy(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">ادغام PDF</h1>
          <p className="text-lg text-(--text-secondary)">
            چند فایل PDF را به یک فایل واحد تبدیل کنید
          </p>
        </div>

        <Alert variant="info">
          عنوان و اطلاعات کلی سند از اولین PDF می‌آیند. نشانک‌ها و ساختار دسترس‌پذیری فایل‌های بعدی
          ممکن است منتقل نشوند. فایل‌هایی که نشانگر امضای دیجیتال دارند بازنویسی نمی‌شوند.
        </Alert>

        <Card className="p-6 space-y-4" aria-busy={busy}>
          <div className="flex flex-col gap-3">
            <label
              htmlFor="merge-pdf-files"
              className="text-sm font-semibold text-(--text-primary)"
            >
              فایل‌های PDF خود را اینجا بکشید یا انتخاب کنید
            </label>
            <div
              className="pdf-file-dropzone relative rounded-md focus-within:ring-2 focus-within:ring-primary border-2 border-dashed border-(--border-medium) bg-(--surface-2) p-8 text-center transition-colors hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)]"
              inert={!pickerReady}
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add(
                  'border-primary',
                  'bg-[rgb(var(--color-primary-rgb)/0.05)]',
                );
              }}
              onDragLeave={(e) => {
                e.currentTarget.classList.remove(
                  'border-primary',
                  'bg-[rgb(var(--color-primary-rgb)/0.05)]',
                );
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove(
                  'border-primary',
                  'bg-[rgb(var(--color-primary-rgb)/0.05)]',
                );
                onSelectFiles(e.dataTransfer.files);
              }}
            >
              <input
                ref={fileInput}
                id="merge-pdf-files"
                type="file"
                aria-label="انتخاب فایل PDF"
                accept="application/pdf"
                multiple
                disabled={busy || !pickerReady}
                onClick={resetPicker}
                onChange={(e) => onSelectFiles(e.currentTarget.files)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'merge-pdf-error' : 'merge-pdf-help'}
              />
              <div className="space-y-2">
                <div className="text-3xl">📄</div>
                <div className="text-sm font-semibold text-(--text-primary)">
                  فایل‌های PDF را اینجا بکشید
                </div>
                <div className="text-xs text-(--text-muted)">یا کلیک کنید تا فایل انتخاب کنید</div>
              </div>
            </div>
            <div id="merge-pdf-help" className="text-xs text-(--text-muted)">
              می‌توانید چند فایل PDF را هم‌زمان انتخاب کنید.
            </div>
          </div>

          {files.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-(--text-muted)">
                فایل‌ها را بکشید و رها کنید یا از دکمه‌های بالا/پایین استفاده کنید.
              </p>
              {files.map((item, index) => (
                <div
                  key={item.id}
                  draggable={!busy}
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => onDragOver(e, index)}
                  onDragEnd={() => setDragIndex(null)}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border bg-(--surface-1) px-4 py-3 cursor-grab active:cursor-grabbing transition-colors ${
                    dragIndex === index ? 'border-primary bg-primary/5' : 'border-(--border-light)'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-(--text-muted) select-none">⋮⋮</span>
                    <div className="min-w-0 text-sm text-(--text-primary)">
                      {index + 1}. <bdi className="break-all">{item.file.name}</bdi>{' '}
                      <span className="text-xs text-(--text-muted)">
                        ({formatSize(item.file.size)})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => move(index, index - 1)}
                      disabled={busy || index === 0}
                      className={moveActionClass}
                      aria-label="انتقال به بالا"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, index + 1)}
                      disabled={busy || index === files.length - 1}
                      className={moveActionClass}
                      aria-label="انتقال به پایین"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeFile(item.id)}
                      className={`${fileActionClass} text-sm text-danger`}
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between text-xs text-(--text-muted) pt-2">
                <span>حجم کل: {formatSize(totalSize)}</span>
                <span>{files.length} فایل</span>
              </div>
              {totalSize > (MAX_TOTAL_SIZE_BYTES * WARNING_THRESHOLD_PERCENT) / 100 && (
                <div
                  className="rounded-md border border-yellow-300 bg-yellow-50 dark:bg-yellow-900/20 dark:border-yellow-700 px-4 py-2 text-xs text-yellow-700 dark:text-yellow-300"
                  role="alert"
                >
                  ⚠️ حجم فایل‌ها زیاد است. پردازش ممکن است کند شود یا مرورگر کرش کند. حداکثر حجم
                  توصیه‌شده: {MAX_TOTAL_SIZE_MB} مگابایت.
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm text-(--text-muted)">
              تعداد فایل ها: {files.length} | حجم کل: {(totalSize / 1024 / 1024).toFixed(2)} MB
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (!running.current) {
                    invalidate();
                    resetPicker();
                    setFiles([]);
                  }
                }}
                disabled={busy || files.length === 0}
              >
                پاک کردن لیست
              </Button>
              <Button type="button" onClick={onMerge} disabled={busy}>
                {busy ? 'در حال ادغام...' : 'ادغام PDF'}
              </Button>
            </div>
          </div>

          {busy ? <ProgressBar value={progress} /> : null}

          {error ? (
            <Alert id="merge-pdf-error" variant="danger">
              {typeof error === 'string' ? (
                error
              ) : (
                <>
                  فایل {(error.index + 1).toLocaleString('fa-IR')}،{' '}
                  <bdi className="break-all">{error.name}</bdi> — {error.message}
                </>
              )}
            </Alert>
          ) : null}

          {downloadUrl ? (
            <Alert variant="success">
              فایل آماده است.{' '}
              <a
                className="font-semibold underline"
                href={downloadUrl}
                download="merged.pdf"
                onClick={() =>
                  void recordHistory({
                    tool: 'pdf-merge',
                    inputSummary: `تعداد فایل: ${files.length}`,
                    outputSummary: 'دانلود فایل ادغام‌شده',
                  })
                }
              >
                دانلود فایل
              </a>
            </Alert>
          ) : null}
        </Card>
        <RecentHistoryCard
          title="آخرین عملیات PDF"
          toolPrefixes={['pdf-']}
          toolIds={['image-to-pdf']}
        />
      </div>
    </div>
  );
}
