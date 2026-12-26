'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import { createPdfWorkerClient, type PdfWorkerClient } from '@/features/pdf-tools/workerClient';
import { parsePageOrder } from '@/features/pdf-tools/utils/pageOrder';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';

const unique = (values: number[]) => new Set(values).size === values.length;

export default function ReorderPagesPage() {
  const pickerReady = usePdfPickerReady();
  const [file, setFile] = useState<File | null>(null);
  const [pagesInput, setPagesInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const workerRef = useRef<PdfWorkerClient | null>(null);
  const selectionRef = useRef(0);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      selectionRef.current += 1;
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
    const selection = ++selectionRef.current;
    workerRef.current?.cancel();
    setFile(null);
    setInspecting(false);
    setError(null);
    setTotalPages(null);
    setDownloadUrl(null);

    if (!fileList || fileList.length === 0) {
      return;
    }

    const selected = fileList[0];
    if (!selected || (selected.type !== 'application/pdf' && !/\.pdf$/i.test(selected.name))) {
      setError('فقط فایل PDF قابل انتخاب است.');
      return;
    }
    if (!selected.size || selected.size > 50 * 1024 * 1024) {
      setError('یک فایل PDF غیرخالی و حداکثر ۵۰ مگابایتی انتخاب کنید.');
      return;
    }

    setInspecting(true);
    try {
      const worker = getWorker();
      const buffer = await selected.arrayBuffer();
      if (selectionRef.current !== selection) {
        return;
      }
      const pages = await worker.countPages({ file: buffer });
      if (selectionRef.current === selection) {
        setPagesInput(pages === 1 ? '1' : `1-${pages}`);
        setTotalPages(pages);
        setFile(selected);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای نامشخص رخ داد.';
      if (selectionRef.current === selection) {
        setError(message);
      }
    } finally {
      if (selectionRef.current === selection) {
        setInspecting(false);
      }
    }
  };

  const onReorder = async () => {
    setError(null);
    setProgress(0);
    if (!file) {
      setError('ابتدا فایل PDF را انتخاب کنید.');
      return;
    }
    if (!totalPages) {
      setError('تعداد صفحات فایل مشخص نیست.');
      return;
    }

    setBusy(true);
    setDownloadUrl(null);
    try {
      const buffer = await file.arrayBuffer();
      const order = parsePageOrder(pagesInput, totalPages);
      if (order.length !== totalPages) {
        throw new Error('باید همه صفحات را دقیقاً یکبار مشخص کنید.');
      }
      if (!unique(order)) {
        throw new Error('شماره صفحات نباید تکراری باشد.');
      }

      const worker = getWorker();
      const result = await worker.request({ type: 'reorder', file: buffer, pages: order }, (v) =>
        setProgress(Math.round(v * 100)),
      );
      const blob = new Blob([result.buffer], { type: 'application/pdf' });

      setDownloadUrl(URL.createObjectURL(blob));
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای نامشخص رخ داد.';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const isValidPreview = useMemo(() => {
    if (!totalPages) {
      return null;
    }
    try {
      const order = parsePageOrder(pagesInput, totalPages);
      return order.length === totalPages && unique(order);
    } catch {
      return false;
    }
  }, [pagesInput, totalPages]);

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">جابجایی ترتیب صفحات</h1>
          <p className="text-lg text-(--text-secondary)">ترتیب صفحات فایل PDF را تغییر دهید.</p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex flex-col gap-3">
            <label
              htmlFor="reorder-pages-file"
              className="text-sm font-semibold text-(--text-primary)"
            >
              انتخاب فایل PDF
            </label>
            <input
              id="reorder-pages-file"
              type="file"
              aria-label="انتخاب فایل PDF"
              accept="application/pdf"
              disabled={!pickerReady || busy}
              onChange={(e) => {
                void onSelectFile(e.currentTarget.files);
                e.currentTarget.value = '';
              }}
              className="input-field"
            />
          </div>

          {inspecting ? <p role="status">در حال شمارش صفحه‌ها…</p> : null}
          {file ? (
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm text-(--text-secondary)">
              {file.name} | تعداد صفحات: {totalPages ?? '-'}
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <label
              htmlFor="reorder-pages-input"
              className="text-sm font-semibold text-(--text-primary)"
            >
              ترتیب جدید صفحات
            </label>
            <input
              id="reorder-pages-input"
              aria-invalid={isValidPreview === false}
              aria-describedby={isValidPreview === false ? 'reorder-pages-validation' : undefined}
              type="text"
              value={pagesInput}
              disabled={!file || busy}
              onChange={(e) => {
                setPagesInput(e.target.value);
                setDownloadUrl(null);
              }}
              placeholder="مثال: 3,2,1,4"
              className="input-field"
            />
            <div className="text-xs text-(--text-muted)">
              همه صفحات باید یکبار مشخص شوند. مثال: 1-3,5,4
            </div>
          </div>

          {isValidPreview === false && (
            <div id="reorder-pages-validation" className="text-xs text-danger">
              ترتیب صفحات کامل یا یکتا نیست.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void onSelectFile(null)}
              disabled={busy || !file}
            >
              تغییر فایل
            </Button>
            <Button
              type="button"
              onClick={onReorder}
              disabled={busy || !file || isValidPreview !== true}
            >
              {busy ? 'در حال جابجایی...' : 'جابجایی صفحات'}
            </Button>
          </div>

          {busy ? <ProgressBar value={progress} /> : null}

          {error ? <Alert variant="danger">{error}</Alert> : null}

          {downloadUrl ? (
            <Alert variant="success">
              فایل آماده است.{' '}
              <a
                className="font-semibold underline"
                href={downloadUrl}
                download="reordered.pdf"
                onClick={() =>
                  void recordHistory({
                    tool: 'pdf-reorder',
                    inputSummary: `ترتیب صفحات: ${pagesInput}`,
                    outputSummary: 'دانلود فایل مرتب‌شده',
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
