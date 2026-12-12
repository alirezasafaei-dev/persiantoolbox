'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, ProgressBar } from '@/components/ui';
import Alert from '@/shared/ui/Alert';
import { usePdfPickerReady } from '@/features/pdf-tools/usePdfPickerReady';
import { getPdfEditFileSizeError } from '@/features/pdf-tools/utils/editFileSize';
import { createPdfWorkerClient, type PdfWorkerClient } from '@/features/pdf-tools/workerClient';
import { recordHistory } from '@/shared/history/recordHistory';
import RecentHistoryCard from '@/components/features/history/RecentHistoryCard';
import { formatBytesFa } from '@/shared/utils/format';

const POSITIONS = [
  { id: 'center', label: 'مرکز' },
  { id: 'top-left', label: 'بالا چپ' },
  { id: 'top-right', label: 'بالا راست' },
  { id: 'bottom-left', label: 'پایین چپ' },
  { id: 'bottom-right', label: 'پایین راست' },
] as const;

type Position = (typeof POSITIONS)[number]['id'];

const watermarkFont = 'PdfWatermarkVazirmatn';
let fontLoad: Promise<void> | undefined;

function loadWatermarkFont() {
  fontLoad ??= new FontFace(watermarkFont, 'url(/fonts/Vazirmatn-Regular.ttf)')
    .load()
    .then((font) => {
      document.fonts.add(font);
    })
    .catch(() => {
      fontLoad = undefined;
      throw new Error('بارگیری فونت واترمارک ناموفق بود. دوباره تلاش کنید.');
    });
  return fontLoad;
}

async function renderWatermark(text: string, fontSize: number) {
  await loadWatermarkFont();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('مرورگر از رسم واترمارک پشتیبانی نمی‌کند.');
  }

  // A single line is shaped by the browser, including Persian joining and bidi runs.
  const ratio = 3;
  const font = `${fontSize * ratio}px ${watermarkFont}`;
  const direction = /\p{Script=Arabic}/u.test(text) ? 'rtl' : 'ltr';
  context.font = font;
  context.direction = direction;
  context.textAlign = 'left';
  const metrics = context.measureText(text);
  const left = Math.max(0, Math.ceil(metrics.actualBoundingBoxLeft));
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent);
  canvas.width = Math.max(1, left + Math.ceil(metrics.actualBoundingBoxRight)) + 2;
  canvas.height = Math.max(1, ascent + Math.ceil(metrics.actualBoundingBoxDescent)) + 2;
  context.font = font;
  context.direction = direction;
  context.textAlign = 'left';
  context.fillStyle = '#000';
  context.fillText(text, left + 1, ascent + 1);

  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!png) {
    throw new Error('ساخت واترمارک ناموفق بود.');
  }
  return {
    png: await png.arrayBuffer(),
    width: canvas.width / ratio,
    height: canvas.height / ratio,
  };
}

export default function AddWatermarkPage() {
  const pickerReady = usePdfPickerReady();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('محرمانه');
  const [fontSize, setFontSize] = useState(48);
  const [opacity, setOpacity] = useState(0.2);
  const [rotation, setRotation] = useState(45);
  const [position, setPosition] = useState<Position>('center');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [resultSize, setResultSize] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const workerRef = useRef<PdfWorkerClient | null>(null);

  useEffect(() => {
    return () => {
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

  const originalSize = useMemo(() => file?.size ?? 0, [file]);

  const onSelectFile = (fileList: FileList | null) => {
    if (busy) {
      return;
    }
    setFile(null);
    setError(null);
    setDownloadUrl(null);
    setResultSize(null);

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

    setFile(selected);
  };

  const onApply = async () => {
    setError(null);
    setProgress(0);
    if (!file) {
      setError('ابتدا فایل PDF را انتخاب کنید.');
      return;
    }
    if (!text.trim() || text.trim().length > 120) {
      setError('متن واترمارک را در ۱ تا ۱۲۰ نویسه وارد کنید.');
      return;
    }

    if (
      !Number.isFinite(fontSize) ||
      fontSize < 12 ||
      fontSize > 120 ||
      !Number.isFinite(rotation) ||
      Math.abs(rotation) > 90
    ) {
      setError('اندازهٔ فونت و زاویهٔ چرخش را بررسی کنید.');
      return;
    }
    setDownloadUrl(null);
    setResultSize(null);
    setBusy(true);
    try {
      const worker = getWorker();
      const [buffer, stamp] = await Promise.all([
        file.arrayBuffer(),
        renderWatermark(text.trim(), fontSize),
      ]);
      if (workerRef.current !== worker) {
        return;
      }
      const result = await worker.request(
        { type: 'watermark', file: buffer, ...stamp, opacity, rotation, position },
        (value) => setProgress(Math.round(value * 100)),
      );
      if (workerRef.current !== worker) {
        return;
      }
      const blob = new Blob([result.buffer], { type: 'application/pdf' });

      setDownloadUrl(URL.createObjectURL(blob));
      setResultSize(blob.size);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای نامشخص رخ داد.';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-(--text-primary) mb-2">افزودن واترمارک</h1>
          <p className="text-lg text-(--text-secondary)">
            متن واترمارک را به همه صفحات PDF اضافه کنید
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex flex-col gap-3">
            <label htmlFor="watermark-file" className="text-sm font-semibold text-(--text-primary)">
              فایل PDF خود را اینجا بکشید یا انتخاب کنید
            </label>
            <div
              className="pdf-file-dropzone relative rounded-md border-2 border-dashed border-(--border-medium) bg-(--surface-2) p-8 text-center transition-colors hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.05)]"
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
                id="watermark-file"
                type="file"
                aria-label="انتخاب فایل PDF"
                accept="application/pdf"
                disabled={!pickerReady || busy}
                onChange={(e) => onSelectFile(e.target.files)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <div className="space-y-2">
                <div className="text-3xl">🖋️</div>
                <div className="text-sm font-semibold text-(--text-primary)">
                  فایل PDF را اینجا بکشید
                </div>
                <div className="text-xs text-(--text-muted)">یا کلیک کنید تا فایل انتخاب کنید</div>
              </div>
            </div>
          </div>

          {file ? (
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) px-4 py-3 text-sm text-(--text-secondary)">
              {file.name} | حجم اولیه: {formatBytesFa(originalSize)}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="watermark-text"
                className="text-sm font-semibold text-(--text-primary)"
              >
                متن واترمارک
              </label>
              <input
                id="watermark-text"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="مثال: محرمانه"
                maxLength={120}
                dir="auto"
                className="input-field"
              />
              <div className="text-xs text-(--text-muted)">
                متن فارسی و لاتین با قلم وزیرمتن رسم می‌شود. اندازهٔ واترمارک برای جا شدن روی
                صفحه‌های کوچک تنظیم می‌شود.
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="watermark-font-size"
                  className="text-sm font-semibold text-(--text-primary)"
                >
                  اندازه فونت
                </label>
                <input
                  id="watermark-font-size"
                  type="number"
                  min={12}
                  max={120}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="input-field"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="watermark-opacity"
                  className="text-sm font-semibold text-(--text-primary)"
                >
                  شفافیت
                </label>
                <input
                  id="watermark-opacity"
                  type="range"
                  min={0.05}
                  max={0.9}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                />
                <div className="text-xs text-(--text-muted)">{Math.round(opacity * 100)}%</div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="watermark-rotation"
                className="text-sm font-semibold text-(--text-primary)"
              >
                زاویه چرخش
              </label>
              <input
                id="watermark-rotation"
                type="number"
                min={-90}
                max={90}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="input-field"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label
                htmlFor="watermark-position"
                className="text-sm font-semibold text-(--text-primary)"
              >
                موقعیت
              </label>
              <select
                id="watermark-position"
                className="input-field"
                value={position}
                onChange={(e) => setPosition(e.target.value as Position)}
              >
                {POSITIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFile(null)}
              disabled={busy || !file}
            >
              تغییر فایل
            </Button>
            <Button type="button" onClick={onApply} disabled={busy}>
              {busy ? 'در حال اعمال...' : 'اعمال واترمارک'}
            </Button>
          </div>

          {busy ? <ProgressBar value={progress} /> : null}

          {error ? <Alert variant="danger">{error}</Alert> : null}

          {downloadUrl && resultSize !== null ? (
            <Alert variant="success" className="space-y-2">
              <div>حجم خروجی: {formatBytesFa(resultSize)}</div>
              <div>
                <a
                  className="font-semibold underline"
                  href={downloadUrl}
                  download="watermarked.pdf"
                  onClick={() =>
                    void recordHistory({
                      tool: 'pdf-watermark',
                      inputSummary: 'افزودن واترمارک به PDF',
                      outputSummary: `دانلود فایل با حجم ${formatBytesFa(resultSize)}`,
                    })
                  }
                >
                  دانلود فایل
                </a>
              </div>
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
