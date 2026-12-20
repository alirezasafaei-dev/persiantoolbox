'use client';

import { useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { inkBounds } from '@/features/text-tools/signature-bounds';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '@/shared/analytics/events';
import { useToast } from '@/shared/ui/toast-context';

const colors = [
  ['مشکی', '#000000'],
  ['آبی', '#0000ff'],
  ['سبز', '#006400'],
  ['زرشکی', '#8b0000'],
  ['خاکستری', '#4a4a4a'],
] as const;
const meta = { tool_id: 'signature', category: 'text-tools' };
const subscribe = () => () => {};
type Point = { x: number; y: number };
type Stroke = Point & { id: number; width: number; color: string };

function position(event: PointerEvent<HTMLCanvasElement>) {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
}

function encodeSignature(canvas: HTMLCanvasElement, transparent: boolean, crop: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const { width, height } = canvas;
  const area = crop
    ? inkBounds(ctx.getImageData(0, 0, width, height), 24)
    : { x: 0, y: 0, width, height };
  if (!area) {
    return null;
  }
  const output = document.createElement('canvas');
  output.width = area.width;
  output.height = area.height;
  const dest = output.getContext('2d');
  if (!dest) {
    return null;
  }
  if (!transparent) {
    dest.fillStyle = '#fff';
    dest.fillRect(0, 0, output.width, output.height);
  }
  dest.drawImage(canvas, -area.x, -area.y);
  const png = output.toDataURL('image/png');
  return png.startsWith('data:image/png;base64,') ? png : null;
}

export default function SignatureTool() {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const previous = useRef<HTMLCanvasElement | null>(null);
  const started = useRef(false);
  const completed = useRef(false);
  const [ink, setInk] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [penColor, setPenColor] = useState<string>(colors[0][1]);
  const [penWidth, setPenWidth] = useState(3);
  const [crop, setCrop] = useState(false);
  const [preview, setPreview] = useState(false);

  function begin(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0 || stroke.current) {
      return;
    }
    const canvas = event.currentTarget;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      showToast('امکان رسم در این مرورگر فراهم نیست.', 'error');
      return;
    }
    const { x, y } = position(event);
    const width = (penWidth * canvas.width) / canvas.getBoundingClientRect().width;
    canvas.setPointerCapture(event.pointerId);
    // Keep only one undo snapshot in memory. Clearing discards it immediately.
    if (ink) {
      const backup = previous.current ?? document.createElement('canvas');
      backup.width = canvas.width;
      backup.height = canvas.height;
      const copy = backup.getContext('2d');
      copy?.drawImage(canvas, 0, 0);
      previous.current = copy ? backup : null;
    }
    stroke.current = { id: event.pointerId, x, y, width, color: penColor };
    ctx.fillStyle = penColor;
    ctx.beginPath();
    ctx.arc(x, y, width / 2, 0, 2 * Math.PI);
    ctx.fill();
    setInk(true);
    setCanUndo(!ink || Boolean(previous.current));
    if (!started.current) {
      started.current = true;
      trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_START, meta);
    }
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const last = stroke.current;
    if (!last || last.id !== event.pointerId) {
      return;
    }
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) {
      return;
    }
    const { x, y } = position(event);
    ctx.strokeStyle = last.color;
    ctx.lineWidth = last.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    last.x = x;
    last.y = y;
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current?.id === event.pointerId) {
      stroke.current = null;
    }
  }

  function erase(undo: boolean) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      return;
    }
    stroke.current = null;
    const snapshot = undo ? previous.current : null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (snapshot) {
      ctx.drawImage(snapshot, 0, 0);
    }
    previous.current = null;
    setInk(Boolean(snapshot));
    setCanUndo(false);
  }

  function download(transparent: boolean) {
    const canvas = canvasRef.current;
    if (!canvas || !ink) {
      return;
    }
    try {
      const data = encodeSignature(canvas, transparent, crop);
      if (!data) {
        showToast('تصویر آماده نیست. دوباره امضا بکشید.', 'error');
        return;
      }
      const link = document.createElement('a');
      link.download = transparent ? 'signature-transparent.png' : 'signature.png';
      link.href = data;
      link.click();
      // One successful PNG generation per visit. A browser save cannot be confirmed here.
      if (!completed.current) {
        completed.current = true;
        trackAnalyticsEvent(ANALYTICS_EVENTS.TOOL_COMPLETE, meta);
      }
    } catch {
      showToast('ساخت فایل انجام نشد. دوباره تلاش کنید.', 'error');
    }
  }

  return (
    <section
      aria-label="رسم و دانلود امضا"
      className="space-y-4 rounded-2xl border border-(--border-light) bg-(--surface-1) p-3 shadow-subtle sm:p-5 [@media(scripting:none)]:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset disabled={!ready} className="flex flex-wrap gap-1">
          <legend className="sr-only">رنگ قلم</legend>
          {colors.map(([name, color]) => (
            <button
              type="button"
              key={color}
              aria-label={`قلم ${name}`}
              aria-pressed={penColor === color}
              onClick={() => setPenColor(color)}
              className="grid size-11 place-items-center rounded-xl border border-transparent hover:bg-(--surface-2) aria-pressed:border-(--color-primary) aria-pressed:bg-(--surface-3)"
            >
              <span
                className="grid size-7 place-items-center rounded-full border border-white/40"
                style={{ backgroundColor: color }}
              >
                {penColor === color ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="white"
                    strokeWidth="2.5"
                    className="size-4"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                ) : null}
              </span>
            </button>
          ))}
        </fieldset>
        <label className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-(--text-secondary)">
          ضخامت قلم
          <input
            type="range"
            min={1}
            max={8}
            disabled={!ready}
            value={penWidth}
            onChange={(e) => setPenWidth(Number(e.target.value))}
            aria-label="ضخامت قلم"
            className="h-11 w-24 accent-(--color-primary)"
          />
          <span className="text-sm font-bold tabular-nums">{penWidth.toLocaleString('fa-IR')}</span>
        </label>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-dashed border-slate-400 bg-white">
        <canvas
          ref={canvasRef}
          width={1440}
          height={720}
          aria-label="کادر رسم امضا با انگشت، قلم یا ماوس"
          aria-describedby="signature-privacy"
          className="block h-auto w-full touch-none cursor-crosshair"
          style={
            preview
              ? {
                  backgroundImage:
                    'conic-gradient(#e2e8f0 25%, transparent 0 50%, #e2e8f0 0 75%, transparent 0)',
                  backgroundSize: '24px 24px',
                }
              : undefined
          }
          onPointerDown={begin}
          onPointerMove={draw}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        />
        {!ink ? (
          <p className="pointer-events-none absolute inset-0 grid place-items-center px-3 text-center text-sm text-slate-600">
            {ready ? 'اینجا با انگشت، قلم یا ماوس امضا بکشید' : 'در حال آماده‌سازی کادر…'}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="inline-flex min-h-11 items-center gap-2 text-(--text-secondary)">
          <input
            type="checkbox"
            className="size-5 accent-(--color-primary)"
            disabled={!ready}
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          پیش‌نمایش شفافیت
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => erase(true)}
            className="min-h-11 rounded-lg border border-(--border-light) px-3 text-(--text-primary) disabled:opacity-50"
          >
            برگشت یک حرکت
          </button>
          <button
            type="button"
            disabled={!ink}
            onClick={() => erase(false)}
            className="min-h-11 rounded-lg border border-(--border-light) px-3 text-(--text-primary) disabled:opacity-50"
          >
            پاک کردن
          </button>
        </div>
      </div>
      <div className="space-y-3 border-t border-(--border-light) pt-3">
        <label className="flex min-h-11 items-center gap-2 text-sm text-(--text-secondary)">
          <input
            type="checkbox"
            disabled={!ready}
            checked={crop}
            onChange={(e) => setCrop(e.target.checked)}
            className="size-5 accent-(--color-primary)"
          />
          حذف حاشیهٔ خالی
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!ink}
            onClick={() => download(true)}
            className="min-h-12 rounded-xl bg-(--color-primary) px-3 text-sm font-bold text-(--text-inverted) hover:bg-(--color-primary-hover) disabled:opacity-50"
          >
            دانلود PNG (شفاف)
          </button>
          <button
            type="button"
            disabled={!ink}
            onClick={() => download(false)}
            className="min-h-12 rounded-xl border border-(--color-primary) px-3 text-sm font-bold text-(--color-info) hover:bg-(--surface-2) disabled:opacity-50"
          >
            دانلود PNG (سفید)
          </button>
        </div>
      </div>
    </section>
  );
}
