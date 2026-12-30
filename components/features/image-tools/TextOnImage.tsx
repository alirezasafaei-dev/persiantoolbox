'use client';
import { useState } from 'react';
import Image from 'next/image';
import { Card, Button } from '@/components/ui';
import EditorInput from '@/features/image-tools/components/EditorInput';
import { useImageEditor } from '@/features/image-tools/hooks/useImageEditor';
import { layoutCaption, type CaptionPosition } from '@/features/image-tools/utils/caption';

export default function TextOnImagePage() {
  const editor = useImageEditor();
  const { source, result, busy, download, invalidate } = editor;
  const originalUrl = source?.url;
  const resultUrl = result?.url;
  const [text, setText] = useState('');
  const [fontSize, setFontSize] = useState('48');
  const [fontColor, setFontColor] = useState('#ffffff');
  const [position, setPosition] = useState<CaptionPosition>('bottom');
  const [allowFit, setAllowFit] = useState(true);
  const addText = () =>
    editor.render({
      name: 'text-on-image',
      type: 'image/png',
      draw(ctx, img) {
        const size = Number(fontSize);
        const layout = layoutCaption(ctx, text, size, position, allowFit);
        ctx.drawImage(img, 0, 0);
        ctx.fillStyle = fontColor;
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = Math.min(6, ctx.canvas.width / 160);
        ctx.shadowOffsetY = Math.min(2, ctx.canvas.height / 200);
        for (const line of layout.lines) {
          ctx.direction = line.direction;
          ctx.fillText(line.text, ctx.canvas.width / 2, line.y);
        }
        return layout.size === size
          ? undefined
          : `برای نمایش متن کامل، اندازهٔ قلم به ${layout.size.toLocaleString('fa-IR')} تغییر کرد.`;
      },
    });

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-info-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            افزودن متن به تصویر
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            متن دلخواه را با رنگ و اندازه دلخواه روی تصویر قرار دهید. پردازش کاملاً محلی.
          </p>
        </div>
      </section>

      <Card className="p-6 space-y-4">
        <EditorInput editor={editor} />
        {originalUrl ? (
          <div className="space-y-4">
            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
              <div className="col-span-2">
                <label htmlFor="text-on-img-text" className="text-xs text-(--text-muted)">
                  متن
                </label>
                <textarea
                  id="text-on-img-text"
                  rows={3}
                  dir="auto"
                  autoComplete="off"
                  value={text}
                  onChange={(e) => {
                    invalidate();
                    setText(e.target.value);
                  }}
                  placeholder="متن مورد نظر..."
                  className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
                  aria-label="متن روی تصویر"
                />
              </div>
              <div>
                <label htmlFor="text-on-img-size" className="text-xs text-(--text-muted)">
                  اندازه فونت
                </label>
                <input
                  id="text-on-img-size"
                  type="number"
                  autoComplete="off"
                  min={1}
                  max={800}
                  step={1}
                  value={fontSize}
                  onChange={(e) => {
                    invalidate();
                    setFontSize(e.target.value);
                  }}
                  className="w-full mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
                  aria-label="اندازه فونت"
                />
              </div>
              <div>
                <label htmlFor="text-on-img-color" className="text-xs text-(--text-muted)">
                  رنگ متن
                </label>
                <input
                  id="text-on-img-color"
                  type="color"
                  value={fontColor}
                  autoComplete="off"
                  onChange={(e) => {
                    invalidate();
                    setFontColor(e.target.value);
                  }}
                  className="w-full mt-1 h-10 rounded-md border border-(--border-light)"
                  aria-label="رنگ متن"
                />
              </div>
            </div>

            <label className="flex min-h-11 items-center gap-2 text-sm text-(--text-secondary)">
              <input
                type="checkbox"
                checked={allowFit}
                autoComplete="off"
                onChange={(event) => {
                  invalidate();
                  setAllowFit(event.currentTarget.checked);
                }}
              />
              اگر متن جا نشد، اندازهٔ قلم را تا نصف کاهش بده
            </label>
            <p className="text-sm text-(--text-muted)">
              اندازهٔ قلم نسبت به تصویر ۸۰۰ پیکسلی است. برای شروع سطر تازه، Enter بزنید.
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'top' as const, label: 'بالا' },
                { value: 'center' as const, label: 'وسط' },
                { value: 'bottom' as const, label: 'پایین' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    invalidate();
                    setPosition(opt.value);
                  }}
                  aria-pressed={position === opt.value}
                  className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${position === opt.value ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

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
                    priority
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs text-(--text-muted)">خروجی</div>
                <div className="relative rounded-lg border border-(--border-light) overflow-hidden bg-(--bg-subtle)">
                  {resultUrl ? (
                    <Image
                      src={resultUrl}
                      alt="تصویر با متن"
                      width={400}
                      height={300}
                      className="w-full h-auto"
                      unoptimized
                    />
                  ) : (
                    <div className="flex items-center justify-center h-48 text-sm text-(--text-muted)">
                      متن را وارد کنید و روی افزودن کلیک کنید
                    </div>
                  )}
                </div>
              </div>
            </div>

            {result?.notice ? <p role="status">{result.notice}</p> : null}
            <div className="flex flex-wrap gap-3">
              <Button onClick={addText} disabled={busy || !text.trim()}>
                {busy ? 'در حال پردازش...' : 'افزودن متن'}
              </Button>
              {resultUrl ? <Button onClick={download}>دانلود</Button> : null}
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
