'use client';
import { useState } from 'react';
import Image from 'next/image';
import { Card, Button } from '@/components/ui';
import EditorInput from '@/features/image-tools/components/EditorInput';
import { useImageEditor } from '@/features/image-tools/hooks/useImageEditor';

export default function RotateImagePage() {
  const editor = useImageEditor();
  const { source, result, busy, download, invalidate } = editor;
  const [degrees, setDegrees] = useState('90');
  const rotation = Number(degrees);
  const valid =
    degrees.trim() !== '' &&
    Number.isFinite(rotation) &&
    Math.abs(rotation) <= Number.MAX_SAFE_INTEGER;
  const change = (value: string) => {
    invalidate();
    setDegrees(value);
  };
  const originalUrl = source?.url;
  const resultUrl = result?.url;
  const rotate = () => {
    if (!source || !valid) {
      return;
    }
    const img = source.image;
    const rad = ((rotation % 360) * Math.PI) / 180;
    const sin = Math.abs(Math.sin(rad));
    const cos = Math.abs(Math.cos(rad));
    void editor.render({
      name: 'rotated-image',
      type: 'image/png',
      width: Math.round(img.naturalWidth * cos + img.naturalHeight * sin),
      height: Math.round(img.naturalWidth * sin + img.naturalHeight * cos),
      draw(ctx, image) {
        ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
      },
    });
  };

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-info-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">چرخش تصویر</h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            تصویر خود را با هر زاویه‌ای بچرخانید. پردازش کاملاً محلی در مرورگر.
          </p>
        </div>
      </section>

      <Card className="p-6 space-y-4">
        <EditorInput editor={editor} />
        {originalUrl ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              {[90, 180, 270, -90].map((deg) => (
                <Button
                  key={deg}
                  variant={rotation === deg ? 'primary' : 'secondary'}
                  aria-pressed={rotation === deg && valid}
                  onClick={() => change(String(deg))}
                >
                  {`${deg}°`}
                </Button>
              ))}
              <input
                type="number"
                value={degrees}
                step="any"
                autoComplete="off"
                aria-invalid={!valid}
                onChange={(e) => change(e.target.value)}
                className="w-20 rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-center text-sm text-(--text-primary)"
                aria-label="زاویه چرخش"
              />
            </div>

            {!valid ? <p role="alert">زاویه را به صورت عدد وارد کنید.</p> : null}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="text-xs text-(--text-muted)">اصلی</div>
                <div className="relative aspect-square rounded-lg border border-(--border-light) overflow-hidden">
                  <Image
                    src={originalUrl}
                    alt="تصویر اصلی"
                    fill
                    className="object-contain"
                    unoptimized
                    priority
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs text-(--text-muted)">خروجی</div>
                <div className="relative aspect-square rounded-lg border border-(--border-light) overflow-hidden bg-(--bg-subtle)">
                  {resultUrl ? (
                    <Image
                      src={resultUrl}
                      alt="تصویر چرخانده شده"
                      fill
                      className="object-contain"
                      unoptimized
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full text-sm text-(--text-muted)">
                      روی چرخش کلیک کنید
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button onClick={rotate} disabled={busy || !valid}>
                {busy ? 'در حال پردازش...' : 'چرخش'}
              </Button>
              {resultUrl ? <Button onClick={download}>دانلود</Button> : null}
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
