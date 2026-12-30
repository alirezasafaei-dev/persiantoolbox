'use client';

import Image from 'next/image';
import { Button, Card } from '@/components/ui';
import EditorInput from '@/features/image-tools/components/EditorInput';
import { useImageEditor } from '@/features/image-tools/hooks/useImageEditor';
import {
  clearPlainBackground,
  PLAIN_PIXEL_LIMIT,
} from '@/features/image-tools/utils/plain-background';
import { formatBytesFa } from '@/features/image-tools/utils/format';

export default function ImageBackgroundRemover() {
  const editor = useImageEditor(PLAIN_PIXEL_LIMIT);
  const { source, result, busy, reset, download } = editor;
  const remove = () => {
    if (!source) {
      return;
    }
    void editor.render({
      name: `${source.file.name.replace(/\.[^.]+$/, '')}-no-bg`,
      type: 'image/png',
      async draw(ctx, img, signal) {
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        await clearPlainBackground(pixels, signal);
        signal.throwIfAborted();
        ctx.putImageData(pixels, 0, 0);
      },
    });
  };

  return (
    <Card className="space-y-5 p-4 sm:p-6">
      <h1 className="text-2xl font-bold text-(--text-primary)">حذف پس‌زمینهٔ سادهٔ تصویر</h1>
      <p className="text-sm leading-7 text-(--text-secondary)">
        رنگ یک‌دست متصل به لبه‌های عکس در همین مرورگر شفاف می‌شود. از عکسی با حاشیهٔ مات و تک‌رنگ و
        حداکثر ۸ میلیون پیکسل استفاده کنید. اگر رنگ سوژه به زمینه نزدیک باشد، ممکن است بخشی از آن هم
        حذف شود. نواحی محصور داخل سوژه باقی می‌مانند.
      </p>
      <EditorInput editor={editor} />
      {source ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm text-(--text-muted)">تصویر اصلی</p>
              <Image
                src={source.url}
                alt="تصویر اصلی"
                width={source.image.naturalWidth}
                height={source.image.naturalHeight}
                unoptimized
                className="w-full max-h-80 object-contain rounded-lg border border-(--border-light)"
              />
            </div>
            {result ? (
              <div className="space-y-2">
                <p className="text-sm text-(--text-muted)">
                  پیش‌نمایش PNG · {formatBytesFa(result.size)}
                </p>
                <Image
                  src={result.url}
                  alt="تصویر بدون پس‌زمینه"
                  width={result.width}
                  height={result.height}
                  unoptimized
                  className="w-full max-h-80 object-contain rounded-lg border border-(--border-light)"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(var(--border-light) 0% 25%, transparent 0% 50%)',
                    backgroundSize: '16px 16px',
                  }}
                />
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3">
            {result ? (
              <Button type="button" onClick={download}>
                دانلود بدون پس‌زمینه
              </Button>
            ) : (
              <Button type="button" onClick={remove} disabled={busy}>
                {busy ? 'در حال حذف پس‌زمینه…' : 'حذف پس‌زمینه'}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={reset}>
              {busy ? 'لغو و پاک کردن' : 'تصویر جدید'}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
