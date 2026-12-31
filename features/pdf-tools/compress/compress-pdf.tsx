'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import {
  createPdfWorkerClient,
  pdfFailureMessage,
  PdfWorkerTaskError,
  readPdfFile,
  type PdfWorkerClient,
} from '@/features/pdf-tools/workerClient';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';
import { formatBytesFa } from '@/shared/utils/format';
import { trackAnalyticsEvent, ANALYTICS_EVENTS } from '@/shared/analytics/events';

const MAX_FILE_SIZE_MB = 50;
const MAX_BATCH_SIZE_MB = 200;
const MAX_BATCH_FILES = 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_BATCH_SIZE_BYTES = MAX_BATCH_SIZE_MB * 1024 * 1024;

type SelectedFile = {
  file: File;
  id: string;
  downloadName: string;
  result?: { url: string; size: number } | undefined;
  error: string | null;
};

export default function CompressPdfPage() {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const workerRef = useRef<PdfWorkerClient | null>(null);
  const downloadUrls = useRef(new Map<string, string>());
  const nextFileId = useRef(0);

  useEffect(() => {
    const urls = downloadUrls.current;

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const releaseDownload = (id: string) => {
    const url = downloadUrls.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      downloadUrls.current.delete(id);
    }
  };

  const totalSize = useMemo(() => files.reduce((sum, item) => sum + item.file.size, 0), [files]);

  const onSelectFiles = (fileList: FileList | null) => {
    if (busy || !fileList?.length) {
      return;
    }

    setError(null);
    const usedNames = new Set(files.map((item) => item.downloadName.toLowerCase()));
    const next: SelectedFile[] = [];
    const errors = new Set<string>();
    let batchSize = totalSize;
    Array.from(fileList).forEach((file) => {
      if (file.type !== 'application/pdf') {
        errors.add(`${file.name}: فقط فایل PDF.`);
        return;
      }
      if (!file.size) {
        errors.add(`فایل ${file.name} خالی است.`);
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.add(
          `حجم فایل ${file.name} از ${MAX_FILE_SIZE_MB.toLocaleString('fa-IR')} مگابایت بیشتر است.`,
        );
        return;
      }
      if (files.length + next.length >= MAX_BATCH_FILES) {
        errors.add(
          `حداکثر ${MAX_BATCH_FILES.toLocaleString('fa-IR')} فایل در هر دسته قابل انتخاب است.`,
        );
        return;
      }
      if (batchSize + file.size > MAX_BATCH_SIZE_BYTES) {
        errors.add(
          `حجم کل فایل‌ها نباید از ${MAX_BATCH_SIZE_MB.toLocaleString('fa-IR')} مگابایت بیشتر باشد.`,
        );
        return;
      }
      const stem = file.name.replace(/\.pdf$/i, '');
      let downloadName = `${stem}_compressed.pdf`;
      let suffix = 2;
      while (usedNames.has(downloadName.toLowerCase())) {
        downloadName = `${stem}_compressed-${suffix}.pdf`;
        suffix += 1;
      }
      usedNames.add(downloadName.toLowerCase());
      next.push({ file, id: String(nextFileId.current++), downloadName, error: null });
      batchSize += file.size;
    });

    if (errors.size > 0) {
      setError([...errors].slice(0, 3).join(' | '));
    }

    setFiles((prev) => [...prev, ...next]);
  };

  const removeFile = (id: string) => {
    setError(null);
    releaseDownload(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const onCompress = async () => {
    if (workerRef.current) {
      return;
    }
    setError(null);
    setProgress(0);
    if (files.length === 0) {
      setError('ابتدا فایل PDF را انتخاب کنید.');
      return;
    }

    const worker = createPdfWorkerClient();
    workerRef.current = worker;
    setBusy(true);

    try {
      const total = files.length;
      let succeeded = 0;
      files.forEach((item) => releaseDownload(item.id));
      setFiles((prev) => prev.map((file) => ({ ...file, result: undefined, error: null })));

      for (let i = 0; i < total; i++) {
        const item = files[i];
        if (!item) {
          continue;
        }
        let result;
        try {
          const buffer = await readPdfFile(item.file);
          if (workerRef.current !== worker) {
            return;
          }
          result = await worker.request({ type: 'compress', file: buffer }, (value) => {
            const fileProgress = (i + value) / total;
            setProgress(Math.round(fileProgress * 100));
          });
        } catch (failure) {
          if (workerRef.current !== worker) {
            return;
          }
          if (!(failure instanceof PdfWorkerTaskError)) {
            throw failure;
          }
          setFiles((prev) =>
            prev.map((file) => (file.id === item.id ? { ...file, error: failure.message } : file)),
          );
          setProgress(Math.round(((i + 1) / total) * 100));
          continue;
        }

        if (workerRef.current !== worker) {
          return;
        }
        const blob = new Blob([result.buffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        downloadUrls.current.set(item.id, url);
        succeeded += 1;
        setFiles((prev) =>
          prev.map((file) =>
            file.id === item.id ? { ...file, result: { url, size: blob.size } } : file,
          ),
        );
      }

      if (succeeded === 0) {
        return;
      }
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, {
        tool_id: 'compress-pdf',
        category: 'pdf',
        file_count: succeeded,
      });
      void recordHistory({
        tool: 'pdf-compress',
        inputSummary: `تعداد فایل: ${total}`,
        outputSummary: `فشرده‌سازی ${succeeded} فایل`,
      });
    } catch (e) {
      const message = pdfFailureMessage(
        e,
        'فشرده‌سازی متوقف شد. فایل‌های باقی‌مانده را دوباره امتحان کنید.',
      );
      if (workerRef.current === worker) {
        setError(message);
      }
    } finally {
      if (workerRef.current === worker) {
        workerRef.current = null;
        worker.terminate();
        setBusy(false);
      }
    }
  };

  const completed = files.filter((file) => file.result);
  const totalOriginal = completed.reduce((sum, file) => sum + file.file.size, 0);
  const totalCompressed = completed.reduce((sum, file) => sum + (file.result?.size ?? 0), 0);
  const savedPercent =
    totalOriginal > 0 && totalCompressed > 0
      ? Math.max(0, ((totalOriginal - totalCompressed) / totalOriginal) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">فشرده سازی PDF</h1>
          <p className="text-lg text-(--text-secondary)">
            کاهش حجم فایل PDF — پشتیبانی از چند فایل هم‌زمان
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex flex-col gap-3">
            <label
              htmlFor="compress-pdf-files"
              className="text-sm font-semibold text-(--text-primary)"
            >
              فایل PDF خود را اینجا بکشید یا انتخاب کنید
            </label>
            <div
              className="pdf-file-dropzone relative rounded-md border-2 border-dashed border-(--border-medium) bg-(--surface-2) p-8 text-center transition-colors hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)]"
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
                id="compress-pdf-files"
                type="file"
                aria-label="انتخاب فایل PDF"
                aria-describedby="compress-pdf-limits"
                accept="application/pdf"
                multiple
                disabled={busy}
                onChange={(event) => {
                  onSelectFiles(event.currentTarget.files);
                  event.currentTarget.value = '';
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <div className="space-y-2">
                <div className="text-3xl">📄</div>
                <div className="text-sm font-semibold text-(--text-primary)">
                  فایل PDF را اینجا بکشید
                </div>
                <div className="text-xs text-(--text-muted)">یا کلیک کنید تا فایل انتخاب کنید</div>
              </div>
            </div>
            <p id="compress-pdf-limits" className="text-xs text-(--text-muted)">
              حداکثر {MAX_BATCH_FILES.toLocaleString('fa-IR')} فایل در هر دسته،{' '}
              {MAX_FILE_SIZE_MB.toLocaleString('fa-IR')} مگابایت برای هر فایل و{' '}
              {MAX_BATCH_SIZE_MB.toLocaleString('fa-IR')} مگابایت برای مجموع فایل‌ها.
            </p>
            <div className="text-xs text-(--text-muted)">
              می‌توانید چند فایل PDF را هم‌زمان انتخاب و فشرده کنید.
            </div>
          </div>

          {files.length > 0 && (
            <div className="space-y-2">
              {files.map((item, index) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3"
                >
                  <div className="min-w-0 text-sm text-(--text-primary)">
                    {index + 1}. <bdi className="break-all">{item.file.name}</bdi>{' '}
                    <span className="text-xs text-(--text-muted)">
                      ({formatBytesFa(item.file.size)}
                      {item.result && item.result.size < item.file.size
                        ? ` → ${formatBytesFa(item.result.size)} (${(((item.file.size - item.result.size) / item.file.size) * 100).toFixed(1)}% ↓)`
                        : ''}
                      )
                    </span>
                    {item.result?.size === item.file.size ? (
                      <p className="mt-1 text-xs text-(--text-muted)">
                        حجم کاهش نیافت. فایل اصلی برای دانلود آماده است.
                      </p>
                    ) : null}
                    {item.error ? (
                      <p role="alert" className="mt-1 break-words text-xs text-danger">
                        <span className="sr-only">
                          فایل {(index + 1).toLocaleString('fa-IR')}،{' '}
                        </span>
                        {item.error}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => removeFile(item.id)}
                      disabled={busy}
                      className="text-sm text-danger hover:brightness-90"
                    >
                      حذف
                    </button>
                    {item.result ? (
                      <a
                        href={item.result.url}
                        download={item.downloadName}
                        className="text-sm font-semibold text-primary hover:underline"
                      >
                        دانلود
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between text-xs text-(--text-muted) pt-2">
                <span>حجم کل ورودی‌ها: {formatBytesFa(totalSize)}</span>
                <span>{files.length} فایل</span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                files.forEach((file) => releaseDownload(file.id));
                setFiles([]);
                setError(null);
              }}
              disabled={busy || files.length === 0}
            >
              پاک کردن لیست
            </Button>
            <Button type="button" onClick={onCompress} disabled={busy || files.length === 0}>
              {busy
                ? `در حال فشرده سازی... (${Math.round(progress)}%)`
                : `فشرده سازی ${files.length > 1 ? `${files.length} فایل` : 'PDF'}`}
            </Button>
            {busy ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const worker = workerRef.current;
                  workerRef.current = null;
                  worker?.terminate();
                  setBusy(false);
                  setError('پردازش PDF لغو شد.');
                }}
              >
                لغو پردازش
              </Button>
            ) : null}
          </div>

          {busy ? <ProgressBar value={progress} /> : null}

          {error ? <Alert variant="danger">{error}</Alert> : null}

          {savedPercent > 0 && (
            <Alert variant="success" className="space-y-2">
              <div>
                حجم کل {completed.length.toLocaleString('fa-IR')} فایل موفق:{' '}
                {formatBytesFa(totalOriginal)} → {formatBytesFa(totalCompressed)} | صرفه جویی:{' '}
                {savedPercent.toFixed(1)}%
              </div>
              <div className="text-xs opacity-80">
                توجه: میزان کاهش حجم بسته به ساختار فایل متفاوت است.
              </div>
            </Alert>
          )}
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
