'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { Button, Card } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import { createPdfWorkerClient, type PdfWorkerClient } from '@/features/pdf-tools/workerClient';
import { loadJsZip } from '@/features/pdf-tools/lazy-deps';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';
import { trackSplitPdfOutcome } from '@/lib/analytics/trackSplitPdfOutcome';

type SplitPlan =
  | { kind: 'file' | 'pages'; message: string }
  | { kind: 'ready'; pagesPerPart: number; preview: string };

function planSplit(total: number, input: string): SplitPlan {
  if (total < 2) {
    return {
      kind: 'file',
      message:
        total === 1
          ? 'این فایل فقط یک صفحه دارد. برای تقسیم، فایلی با حداقل ۲ صفحه انتخاب کنید.'
          : 'این فایل صفحه‌ای برای تقسیم ندارد. یک PDF با حداقل ۲ صفحه انتخاب کنید.',
    };
  }

  const value = toEnglishDigits(input.trim());
  const pagesPerPart = Number(value);
  const minimum = Math.ceil(total / 100);
  if (!/^\d+$/.test(value) || pagesPerPart < minimum || pagesPerPart >= total) {
    return {
      kind: 'pages',
      message:
        total === 2
          ? 'این فایل دو صفحه دارد. برای هر بخش ۱ صفحه وارد کنید.'
          : `برای هر بخش ${minimum.toLocaleString('fa-IR')} تا ${(total - 1).toLocaleString('fa-IR')} صفحه انتخاب کنید. فقط عدد صحیح بنویسید.`,
    };
  }

  const parts = Math.ceil(total / pagesPerPart);
  const last = total % pagesPerPart || pagesPerPart;
  return {
    kind: 'ready',
    pagesPerPart,
    preview: `با این تنظیم ${parts.toLocaleString('fa-IR')} فایل PDF می‌گیرید. بخش آخر ${last.toLocaleString('fa-IR')} صفحه دارد.`,
  };
}

export default function SplitPdfPage() {
  const pickerReady = usePdfPickerReady();
  const [file, setFile] = useState<File | null>(null);
  const [pagesInput, setPagesInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [counting, setCounting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const plan = totalPages === null ? null : planSplit(totalPages, pagesInput);
  const fileInvalid = plan?.kind === 'file' || (!file && Boolean(error));
  const pagesInvalid = plan?.kind === 'pages';
  const message = plan && plan.kind !== 'ready' ? plan.message : error;
  const selectionId = useRef(0);
  const splitOperation = useRef<symbol | null>(null);
  const workerRef = useRef<PdfWorkerClient | null>(null);
  const splitButton = useRef<HTMLButtonElement | null>(null);
  const restoreSplitFocus = useRef(false);

  useEffect(() => {
    if (!busy && restoreSplitFocus.current) {
      restoreSplitFocus.current = false;
      splitButton.current?.focus();
    }
  }, [busy]);

  useEffect(() => {
    return () => {
      selectionId.current += 1;
      splitOperation.current = null;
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

  const onSelectFile = async (fileList: FileList | null) => {
    if (splitOperation.current) {
      return;
    }
    const id = ++selectionId.current;
    setError(null);
    setTotalPages(null);
    setCounting(false);
    setFile(null);
    setDownloadUrl(null);

    if (!fileList || fileList.length === 0) {
      return;
    }

    const selected = fileList[0];
    if (!selected || selected.type !== 'application/pdf') {
      setError('فقط فایل PDF قابل انتخاب است.');
      return;
    }

    try {
      if (selected.size === 0 || selected.size > 50 * 1024 * 1024) {
        throw new Error('یک فایل غیرخالی تا ۵۰ مگابایت انتخاب کنید.');
      }
      setCounting(true);
      const buffer = await selected.arrayBuffer();
      if (selectionId.current !== id) {
        return;
      }
      const pages = await getWorker().countPages({ file: buffer });
      if (selectionId.current === id) {
        setTotalPages(pages);
        setFile(selected);
      }
    } catch (e) {
      if (selectionId.current === id) {
        setError(e instanceof Error ? e.message : 'خطای نامشخص رخ داد.');
      }
    } finally {
      if (selectionId.current === id) {
        setCounting(false);
      }
    }
  };

  const onSplit = async (event: MouseEvent<HTMLButtonElement>) => {
    if (splitOperation.current !== null || !file || plan?.kind !== 'ready') {
      return;
    }
    setError(null);
    setDownloadUrl(null);
    const { pagesPerPart } = plan;
    const operation = Symbol();
    splitOperation.current = operation;
    splitButton.current = event.currentTarget;
    setProgress(0);
    setBusy(true);
    try {
      trackSplitPdfOutcome('tool_start');
      const buffer = await file.arrayBuffer();
      if (splitOperation.current !== operation) {
        return;
      }
      const parts = await getWorker().split(buffer, pagesPerPart, (completed) => {
        if (splitOperation.current === operation) {
          setProgress(completed);
        }
      });
      if (splitOperation.current !== operation) {
        return;
      }
      workerRef.current?.terminate();
      workerRef.current = null;
      const JSZip = await loadJsZip();
      if (splitOperation.current !== operation) {
        return;
      }
      const zip = new JSZip();
      parts.forEach((part, index) => zip.file(`part-${index + 1}.pdf`, part));
      const blob = await zip.generateAsync({ type: 'blob' });

      if (splitOperation.current === operation) {
        setDownloadUrl(URL.createObjectURL(blob));
        trackSplitPdfOutcome('tool_complete');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای نامشخص رخ داد.';
      if (splitOperation.current === operation) {
        setError(message);
        trackSplitPdfOutcome('tool_error');
      }
    } finally {
      if (splitOperation.current === operation) {
        splitOperation.current = null;
        setBusy(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">تقسیم فایل PDF آنلاین</h1>
          <p className="text-lg text-(--text-secondary)">
            فایل را به بخش‌های پشت سر هم تقسیم و همهٔ PDFها را در یک فایل ZIP دانلود کنید.
          </p>
          <p className="mt-2 text-sm text-(--text-muted)">
            برای انتخاب صفحه‌های ناپیوسته، از{' '}
            <Link className="underline" href="/pdf-tools/extract/extract-pages">
              ابزار استخراج صفحات PDF
            </Link>{' '}
            استفاده کنید.
          </p>
        </div>

        <Card className="p-6 space-y-4" aria-busy={busy || counting}>
          <div className="flex flex-col gap-3">
            <label htmlFor="split-pdf-file" className="text-sm font-semibold text-(--text-primary)">
              فایل PDF خود را اینجا بکشید یا انتخاب کنید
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
                onSelectFile(e.dataTransfer.files);
              }}
            >
              <input
                id="split-pdf-file"
                type="file"
                aria-label="انتخاب فایل PDF"
                accept="application/pdf"
                disabled={!pickerReady || busy}
                onChange={(event) => {
                  void onSelectFile(event.currentTarget.files);
                  event.currentTarget.value = '';
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-invalid={fileInvalid}
                aria-describedby={
                  fileInvalid ? 'split-pdf-file-help split-pdf-error' : 'split-pdf-file-help'
                }
              />
              <div className="space-y-2">
                <div className="text-3xl">📄</div>
                <div className="text-sm font-semibold text-(--text-primary)">
                  فایل PDF را اینجا بکشید
                </div>
                <div className="text-xs text-(--text-muted)">یا کلیک کنید تا فایل انتخاب کنید</div>
              </div>
            </div>
            <div id="split-pdf-file-help" className="text-xs text-(--text-muted)">
              فایل PDF با حداقل ۲ صفحه و حجم حداکثر ۵۰ مگابایت انتخاب کنید.
            </div>
          </div>

          {counting ? (
            <div role="status" className="text-sm text-(--text-muted)">
              در حال شمارش صفحه‌ها…
            </div>
          ) : null}

          {file ? (
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm text-(--text-secondary)">
              <bdi className="break-all">{file.name}</bdi> · تعداد صفحات{' '}
              {totalPages?.toLocaleString('fa-IR')}
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <label
              htmlFor="split-pdf-pages"
              className="text-sm font-semibold text-(--text-primary)"
            >
              تعداد صفحات هر بخش
            </label>
            <input
              id="split-pdf-pages"
              type="text"
              value={pagesInput}
              onChange={(e) => {
                setPagesInput(e.target.value);
                if (file) {
                  setError(null);
                }
                setDownloadUrl(null);
              }}
              placeholder="مثال: ۲"
              inputMode="numeric"
              disabled={busy}
              className="input-field"
              aria-invalid={pagesInvalid}
              aria-describedby={
                pagesInvalid ? 'split-pdf-pages-help split-pdf-error' : 'split-pdf-pages-help'
              }
            />
            <div id="split-pdf-pages-help" className="space-y-1 text-sm text-(--text-muted)">
              <p aria-live="polite" className="font-semibold text-(--text-secondary)">
                {plan?.kind === 'ready' ? plan.preview : null}
              </p>
              <p>
                {!file && 'مثلاً با تقسیم ۵ صفحه به بخش‌های ۲ صفحه‌ای، ۳ فایل می‌گیرید. '}
                {plan?.kind === 'pages' &&
                  'در هر بار تقسیم، تعداد فایل‌های خروجی باید بین ۲ و ۱۰۰ باشد. '}
                پیوست‌های سند اصلی به بخش‌ها منتقل نمی‌شوند.
              </p>
            </div>
          </div>

          {message ? (
            <Alert id="split-pdf-error" variant="danger">
              {message}
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void onSelectFile(null)}
              disabled={busy || (!file && !counting && !error)}
            >
              تغییر فایل
            </Button>
            <Button type="button" onClick={onSplit} disabled={busy || plan?.kind !== 'ready'}>
              {busy ? 'در حال تقسیم...' : 'تقسیم صفحات'}
            </Button>
            {busy ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (!splitOperation.current) {
                    return;
                  }
                  splitOperation.current = null;
                  workerRef.current?.cancel();
                  trackSplitPdfOutcome('tool_cancel');
                  restoreSplitFocus.current = true;
                  setBusy(false);
                }}
              >
                لغو تقسیم
              </Button>
            ) : null}
          </div>

          {busy ? (
            <div role="status" className="text-sm text-(--text-muted)">
              {progress === 1
                ? 'در حال ساخت ZIP'
                : `پیشرفت پردازش صفحات: ${Math.floor(progress * 100).toLocaleString('fa-IR')}٪`}
            </div>
          ) : null}

          {downloadUrl ? (
            <Alert variant="success">
              فایل آماده است.{' '}
              <a
                className="font-semibold underline"
                href={downloadUrl}
                download="split.zip"
                onClick={() =>
                  void recordHistory({
                    tool: 'pdf-split',
                    inputSummary: `صفحات در هر بخش: ${pagesInput}`,
                    outputSummary: 'دانلود فایل تقسیم‌شده',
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
