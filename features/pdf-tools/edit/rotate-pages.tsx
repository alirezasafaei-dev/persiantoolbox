'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import { createPdfWorkerClient, type PdfWorkerClient } from '@/features/pdf-tools/workerClient';
import { parsePageRanges } from '@/features/pdf-tools/utils/pageRanges';
import { getPdfEditFileSizeError } from '@/features/pdf-tools/utils/editFileSize';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';

const rotations = [90, 180, 270] as const;
type RotationValue = (typeof rotations)[number];

export default function RotatePagesPage() {
  const pickerReady = usePdfPickerReady();
  const [file, setFile] = useState<File | null>(null);
  const [pagesInput, setPagesInput] = useState('1');
  const [rotation, setRotation] = useState<RotationValue>(90);
  const [error, setError] = useState<string | null>(null);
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
      workerRef.current = createPdfWorkerClient();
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
    setFile(null);
    setError(null);
    setTotalPages(null);
    setDownloadUrl(null);

    if (!fileList || fileList.length === 0) {
      return;
    }

    const selected = fileList[0];
    if (!selected || selected.type !== 'application/pdf') {
      setError('فقط فایل PDF قابل انتخاب است.');
      return;
    }

    const sizeError = getPdfEditFileSizeError(selected.size);
    if (sizeError) {
      setError(sizeError);
      return;
    }

    try {
      const buffer = await selected.arrayBuffer();
      if (selectionRef.current !== selection) {
        return;
      }
      const pages = await getWorker().countPages({ file: buffer });
      if (selectionRef.current === selection) {
        setTotalPages(pages);
        setFile(selected);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای نامشخص رخ داد.';
      if (selectionRef.current === selection) {
        setError(message);
      }
    }
  };

  const onRotate = async () => {
    setError(null);
    setProgress(0);
    setDownloadUrl(null);
    if (!file) {
      setError('ابتدا فایل PDF را انتخاب کنید.');
      return;
    }
    if (!totalPages) {
      setError('تعداد صفحات فایل مشخص نیست.');
      return;
    }

    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const pages = parsePageRanges(pagesInput, totalPages);
      if (pages.length === 0) {
        throw new Error('هیچ صفحه ای انتخاب نشده است.');
      }

      const worker = getWorker();
      const result = await worker.request(
        { type: 'rotate', file: buffer, pages, rotation },
        (value) => setProgress(Math.round(value * 100)),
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

  const rotationLabel = useMemo(() => {
    switch (rotation) {
      case 180:
        return '۱۸۰ درجه';
      case 270:
        return '۲۷۰ درجه';
      default:
        return '۹۰ درجه';
    }
  }, [rotation]);

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">چرخش صفحات</h1>
          <p className="text-lg text-(--text-secondary)">
            صفحات انتخابی را با زاویه دلخواه بچرخانید
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex flex-col gap-3">
            <label
              htmlFor="rotate-pages-file"
              className="text-sm font-semibold text-(--text-primary)"
            >
              انتخاب فایل PDF
            </label>
            <input
              id="rotate-pages-file"
              type="file"
              aria-label="انتخاب فایل PDF"
              accept="application/pdf"
              disabled={!pickerReady || busy}
              onChange={(event) => {
                void onSelectFile(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
              className="input-field"
            />
          </div>

          {file ? (
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm text-(--text-secondary)">
              {file.name} | تعداد صفحات: {totalPages ?? '-'}
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <label
              htmlFor="rotate-pages-input"
              className="text-sm font-semibold text-(--text-primary)"
            >
              صفحات مورد نظر
            </label>
            <input
              id="rotate-pages-input"
              type="text"
              value={pagesInput}
              disabled={busy}
              onChange={(e) => {
                setPagesInput(e.target.value);
                setDownloadUrl(null);
              }}
              placeholder="مثال: 1-3,5,8"
              className="input-field"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {rotations.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={rotation === value}
                disabled={busy}
                onClick={() => {
                  if (rotation !== value) {
                    setRotation(value);
                    setDownloadUrl(null);
                  }
                }}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-(--motion-fast) ${
                  rotation === value
                    ? 'border-transparent bg-primary text-(--text-inverted) shadow-subtle'
                    : 'border-(--border-light) bg-(--surface-1) text-(--text-primary) hover:bg-(--bg-subtle)'
                }`}
              >
                {value}°
              </button>
            ))}
            <span className="text-xs text-(--text-muted)">زاویه انتخاب‌شده: {rotationLabel}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void onSelectFile(null)}
              disabled={busy || !file}
            >
              تغییر فایل
            </Button>
            <Button type="button" onClick={onRotate} disabled={busy || !file || !totalPages}>
              {busy ? 'در حال چرخش...' : 'چرخش صفحات'}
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
                download="rotated.pdf"
                onClick={() =>
                  void recordHistory({
                    tool: 'pdf-rotate',
                    inputSummary: `صفحات: ${pagesInput} | چرخش: ${rotationLabel}`,
                    outputSummary: 'دانلود فایل چرخش‌یافته',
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
