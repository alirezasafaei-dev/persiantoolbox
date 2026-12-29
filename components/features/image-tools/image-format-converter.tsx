'use client';
import { useState } from 'react';
import { Card, Button } from '@/components/ui';
import EditorInput from '@/features/image-tools/components/EditorInput';
import { useImageEditor, type RasterFormat } from '@/features/image-tools/hooks/useImageEditor';
import ImageSizeChange from '@/features/image-tools/components/ImageSizeChange';
import { formatBytesFa as formatBytes } from '@/features/image-tools/utils/format';
import ClientReadyForm from '@/components/ui/ClientReadyForm';

const OUTPUT_FORMATS = [
  { type: 'image/jpeg', label: 'JPG' },
  { type: 'image/png', label: 'PNG' },
  { type: 'image/webp', label: 'WebP' },
] as const;

export default function ImageFormatConverterPage() {
  const editor = useImageEditor();
  const { source, result, busy, invalidate, download } = editor;
  const [format, setFormat] = useState<RasterFormat>('image/jpeg');
  const [quality, setQuality] = useState(90);
  const processFile = () => {
    if (!source) {
      return;
    }
    void editor.render({
      name: source.file.name.replace(/\.[^.]+$/, ''),
      type: format,
      quality: quality / 100,
      draw(ctx, img) {
        if (format === 'image/jpeg') {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        ctx.drawImage(img, 0, 0);
      },
    });
  };

  return (
    <Card className="space-y-5 p-4 sm:p-6">
      <h1 className="text-2xl font-bold text-(--text-primary)">تبدیل فرمت تصویر</h1>
      <p className="text-sm leading-7 text-(--text-secondary)">
        خروجی ثابت است. از تصویر متحرک فقط یک قاب در خروجی می‌ماند. فرادادهٔ EXIF و نمایهٔ رنگ ICC
        ممکن است حذف یا تغییر کنند. در JPG پس‌زمینهٔ شفاف سفید می‌شود.
      </p>
      <EditorInput editor={editor} />
      {source ? (
        <div className="flex justify-center">
          {/* Browser-only object URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={source.url}
            alt="تصویر اصلی"
            className="max-w-full max-h-48 rounded-lg border border-(--border-light)"
          />
        </div>
      ) : null}
      <ClientReadyForm className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2" role="group" aria-label="فرمت خروجی">
            <p className="text-sm font-medium text-(--text-primary)">فرمت خروجی</p>
            <div className="flex flex-wrap gap-2">
              {OUTPUT_FORMATS.map((item) => (
                <Button
                  type="button"
                  key={item.type}
                  variant={format === item.type ? 'primary' : 'secondary'}
                  aria-pressed={format === item.type}
                  onClick={() => {
                    invalidate();
                    setFormat(item.type);
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
          <label className="space-y-2 text-sm font-medium text-(--text-primary)">
            {format === 'image/png'
              ? 'تنظیم کیفیت برای PNG کاربرد ندارد.'
              : `کیفیت ${quality.toLocaleString('fa-IR')}٪`}
            <input
              type="range"
              autoComplete="off"
              min="10"
              max="100"
              value={quality}
              disabled={format === 'image/png'}
              onChange={(e) => {
                invalidate();
                setQuality(Number(e.currentTarget.value));
              }}
              className="w-full"
              aria-label="کیفیت خروجی"
            />
          </label>
        </div>
        <Button onClick={processFile} disabled={!source || busy} fullWidth>
          {busy ? 'در حال تبدیل…' : 'تبدیل فرمت'}
        </Button>
      </ClientReadyForm>
      {result && source ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 bg-(--surface-1) rounded-lg text-center [overflow-wrap:anywhere]">
              <p className="text-xs text-(--text-muted)">ابعاد</p>
              <p className="text-sm font-bold text-(--text-primary)">
                <bdi dir="ltr">
                  {result.width}×{result.height}
                </bdi>
              </p>
            </div>
            <div className="p-3 bg-(--surface-1) rounded-lg text-center">
              <p className="text-xs text-(--text-muted)">حجم اصلی</p>
              <p className="text-sm font-bold text-(--text-primary)">
                {formatBytes(source.file.size)}
              </p>
            </div>
            <div className="p-3 bg-(--surface-1) rounded-lg text-center">
              <p className="text-xs text-(--text-muted)">حجم خروجی</p>
              <p className="text-sm font-bold text-(--text-primary)">{formatBytes(result.size)}</p>
            </div>
            <div className="p-3 bg-(--surface-1) rounded-lg text-center">
              <p className="text-xs text-(--text-muted)">تغییر حجم</p>
              <p className="text-sm font-bold text-(--text-primary)">
                <ImageSizeChange original={source.file.size} compressed={result.size} />
              </p>
            </div>
          </div>

          <Button onClick={download} fullWidth>
            دانلود تصویر تبدیل شده
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
