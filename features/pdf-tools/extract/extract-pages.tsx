'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import {
  createPdfWorkerClient,
  pdfFailureMessage,
  readPdfFile,
  type PdfWorkerClient,
} from '@/features/pdf-tools/workerClient';
import { parsePageRanges } from '@/features/pdf-tools/utils/pageRanges';
import { getPdfEditFileSizeError } from '@/features/pdf-tools/utils/editFileSize';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';

export default function ExtractPagesPage() {
  const pickerReady = usePdfPickerReady();
  const [file, setFile] = useState<File | null>(null);
  const [pagesInput, setPagesInput] = useState('1');
  const [error, setError] = useState<{
    field: 'file' | 'pages' | 'process';
    message: string;
  } | null>(null);
  const [counting, setCounting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const workerRef = useRef<PdfWorkerClient | null>(null);
  const selectionRef = useRef(0);

  useEffect(() => {
    return () => {
      selectionRef.current += 1;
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
    if (busy) {
      return;
    }
    const selection = ++selectionRef.current;
    workerRef.current?.cancel();
    setCounting(false);
    setFile(null);
    setError(null);
    setTotalPages(null);
    setDownloadUrl(null);

    if (!fileList || fileList.length === 0) {
      return;
    }

    const selected = fileList[0];
    if (!selected || selected.type !== 'application/pdf') {
      setError({ field: 'file', message: 'فقط فایل PDF قابل انتخاب است.' });
      return;
    }

    const sizeError = getPdfEditFileSizeError(selected.size);
    if (sizeError) {
      setError({ field: 'file', message: sizeError });
      return;
    }

    try {
      setCounting(true);
      const buffer = await readPdfFile(selected);
      if (selectionRef.current !== selection) {
        return;
      }
      const pages = await getWorker().countPages({ file: buffer });
      if (selectionRef.current === selection) {
        if (!Number.isSafeInteger(pages) || pages < 1) {
          setError({ field: 'file', message: 'فایل صفحه‌ای برای استخراج ندارد.' });
          return;
        }
        setTotalPages(pages);
        setFile(selected);
      }
    } catch (cause) {
      if (selectionRef.current === selection) {
        setError({
          field: 'file',
          message: pdfFailureMessage(
            cause,
            'خواندن صفحه‌های PDF ممکن نشد. یک فایل سالم و بدون رمز انتخاب کنید.',
          ),
        });
      }
    } finally {
      if (selectionRef.current === selection) {
        setCounting(false);
      }
    }
  };

  const onExtract = async () => {
    if (busy || counting || !file || !totalPages) {
      return;
    }
    const selection = selectionRef.current;
    setError(null);
    setProgress(0);
    setDownloadUrl(null);
    let pages: number[];
    try {
      pages = parsePageRanges(pagesInput, totalPages);
    } catch (cause) {
      setError({
        field: 'pages',
        message: cause instanceof Error ? cause.message : 'شمارهٔ صفحات را بررسی کنید.',
      });
      return;
    }

    setBusy(true);
    try {
      const buffer = await readPdfFile(file);
      if (selectionRef.current !== selection) {
        return;
      }
      const result = await getWorker().request({ type: 'extract', file: buffer, pages }, (value) =>
        setProgress(Math.round(value * 100)),
      );
      if (selectionRef.current !== selection) {
        return;
      }
      const blob = new Blob([result.buffer], { type: 'application/pdf' });
      setDownloadUrl(URL.createObjectURL(blob));
    } catch (cause) {
      if (selectionRef.current === selection) {
        setError({
          field: 'process',
          message: pdfFailureMessage(cause, 'استخراج صفحات ممکن نشد. دوباره تلاش کنید.'),
        });
      }
    } finally {
      if (selectionRef.current === selection) {
        setBusy(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">استخراج صفحات PDF</h1>
          <p className="text-lg text-(--text-secondary)">
            صفحات دلخواه را از فایل PDF استخراج کنید
          </p>
        </div>

        <Alert variant="info">
          خروجی شامل صفحات انتخاب‌شده و فرم‌های همان صفحات است. پیوست‌ها، نشانک‌ها و اطلاعات کلی سند
          اصلی منتقل نمی‌شوند.
        </Alert>

        <Card className="p-6 space-y-4" aria-busy={busy || counting}>
          <div className="flex flex-col gap-3">
            <label
              htmlFor="extract-pages-file"
              className="text-sm font-semibold text-(--text-primary)"
            >
              انتخاب فایل PDF
            </label>
            <input
              id="extract-pages-file"
              type="file"
              aria-label="انتخاب فایل PDF"
              accept="application/pdf"
              disabled={!pickerReady || busy}
              onChange={(event) => {
                void onSelectFile(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
              className="input-field"
              aria-invalid={error?.field === 'file'}
              aria-describedby={error?.field === 'file' ? 'extract-pages-error' : undefined}
            />
          </div>

          {counting ? (
            <p role="status" className="text-sm text-(--text-muted)">
              در حال بررسی و شمارش صفحه‌های PDF…
            </p>
          ) : null}

          {file ? (
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm text-(--text-secondary)">
              <bdi className="break-all">{file.name}</bdi> | تعداد صفحات:{' '}
              {totalPages?.toLocaleString('fa-IR')}
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <label
              htmlFor="extract-pages-input"
              className="text-sm font-semibold text-(--text-primary)"
            >
              صفحات مورد نظر
            </label>
            <input
              id="extract-pages-input"
              type="text"
              value={pagesInput}
              disabled={busy}
              onChange={(e) => {
                setPagesInput(e.target.value);
                if (error?.field !== 'file') {
                  setError(null);
                }
                setDownloadUrl(null);
              }}
              placeholder="مثال: 1-3,5,8"
              className="input-field"
              aria-invalid={error?.field === 'pages'}
              aria-describedby={
                error?.field === 'pages'
                  ? 'extract-pages-help extract-pages-error'
                  : 'extract-pages-help'
              }
            />
            <div id="extract-pages-help" className="text-xs text-(--text-muted)">
              شماره‌ها را با ویرگول جدا کنید یا بازه بنویسید (مثلاً ۱ تا ۳ به صورت{' '}
              <bdi dir="ltr">۱-۳</bdi>). صفحات به ترتیب صعودی و بدون تکرار استخراج می‌شوند. مثلاً با
              ۴،۲،۲ ابتدا صفحهٔ ۲ و سپس صفحهٔ ۴ را می‌گیرید.
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void onSelectFile(null)}
              disabled={busy || (!file && !counting && !error)}
            >
              تغییر فایل
            </Button>
            <Button
              type="button"
              onClick={onExtract}
              disabled={busy || counting || !file || !totalPages}
            >
              {busy ? 'در حال استخراج...' : 'استخراج صفحات'}
            </Button>
          </div>

          {busy ? <ProgressBar value={progress} /> : null}

          {error ? (
            <Alert id="extract-pages-error" variant="danger">
              {error.message}
            </Alert>
          ) : null}

          {downloadUrl ? (
            <Alert variant="success">
              فایل آماده است.{' '}
              <a
                className="font-semibold underline"
                href={downloadUrl}
                download="extracted.pdf"
                onClick={() =>
                  void recordHistory({
                    tool: 'pdf-extract-pages',
                    inputSummary: `صفحات: ${pagesInput}`,
                    outputSummary: 'دانلود فایل استخراج‌شده',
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
