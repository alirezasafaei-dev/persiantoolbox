'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { useEffect, useRef, useState } from 'react';
import { encode } from 'uqr';
import { Card, Button } from '@/components/ui';
import { decodeRaster, rasterMime } from '@/shared/utils/raster-image';
import { localControlProps } from './validation-utils';

// Version 40, error correction M, byte mode. Count the entire Data URL for a file.
const BYTE_LIMIT = 2331;
const capacityError =
  'ظرفیت این QR حداکثر ۲۳۳۱ بایت است. متن کوتاه‌تر یا تصویر کوچک‌تری انتخاب کنید.';
const imageError =
  'تصویر قابل خواندن نیست یا نوع فایل با محتوایش سازگار نیست. یک PNG، JPEG یا WebP سالم انتخاب کنید.';

type Source =
  | { kind: 'text'; text: string }
  | { kind: 'reading' }
  | { kind: 'image'; url: string }
  | { kind: 'invalid'; error: string };

function renderPng(bytes: Uint8Array, size: number) {
  const qr = encode(Array.from(bytes), { ecc: 'M', border: 4, boostEcc: false });
  const scale = Math.floor(size / qr.size);
  const offset = Math.floor((size - scale * qr.size) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context || scale < 1) {
    throw new Error('QR canvas unavailable');
  }
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#000';
  qr.data.forEach((row, y) => {
    row.forEach((black, x) => {
      if (black) {
        context.fillRect(offset + x * scale, offset + y * scale, scale, scale);
      }
    });
  });
  const png = canvas.toDataURL('image/png');
  if (!png.startsWith('data:image/png;base64,')) {
    throw new Error('PNG unavailable');
  }
  return png;
}

async function readImage(file: File): Promise<Source> {
  const prefix = `data:${file.type};base64,`;
  if (prefix.length + 4 * Math.ceil(file.size / 3) > BYTE_LIMIT) {
    return { kind: 'invalid', error: capacityError };
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (rasterMime(bytes) !== file.type) {
      return { kind: 'invalid', error: imageError };
    }
    const url = prefix + btoa(String.fromCharCode(...bytes));
    await decodeRaster(url, 8_000_000);
    return { kind: 'image', url };
  } catch (error) {
    return {
      kind: 'invalid',
      error: error instanceof RangeError ? 'تصویر باید حداکثر ۸ میلیون پیکسل باشد.' : imageError,
    };
  }
}

export default function ImageToQRPage() {
  const [source, setSource] = useState<Source>({ kind: 'text', text: '' });
  const [size, setSize] = useState(400);
  const [qr, setQr] = useState('');
  const [failure, setFailure] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const revision = useRef(0);

  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );

  const resetOutput = () => {
    setQr('');
    setFailure('');
  };

  const changeText = (text: string) => {
    revision.current++;
    resetOutput();
    setSource({ kind: 'text', text });
  };

  const selectImage = async (file: File) => {
    const current = ++revision.current;
    resetOutput();
    setSource({ kind: 'reading' });
    const next = await readImage(file);
    if (revision.current === current) {
      setSource(next);
    }
  };

  const text = source.kind === 'text' ? source.text : '';
  const payload = source.kind === 'image' ? source.url : text;
  const bytes = payload.length <= BYTE_LIMIT ? new TextEncoder().encode(payload) : null;
  const tooLarge = !bytes || bytes.length > BYTE_LIMIT;
  const outputError = tooLarge ? capacityError : failure;
  const error = source.kind === 'invalid' ? source.error : outputError;
  const canGenerate = !tooLarge && !!payload.trim();

  const generate = () => {
    resetOutput();
    if (!canGenerate || !bytes) {
      return;
    }
    try {
      setQr(renderPng(bytes, size));
    } catch {
      setFailure('ساخت فایل PNG انجام نشد. دوباره تلاش کنید یا اندازه کوچک‌تری انتخاب کنید.');
    }
  };

  const download = () => {
    if (!qr) {
      return;
    }
    const link = document.createElement('a');
    link.href = qr;
    link.download = 'qr-code.png';
    link.click();
  };

  return (
    <div className="space-y-8">
      <section className="section-surface p-6 md:p-10 space-y-4">
        <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">تولید QR Code</h1>
        <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
          متن، نشانی وب یا تصویر بسیار کوچک را در مرورگر به QR تبدیل کنید. ورودی به سرور فرستاده
          نمی‌شود.
        </p>
      </section>

      <ClientReadyForm className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0 p-5 md:p-6 space-y-4">
          <h2 className="text-lg font-semibold text-(--text-primary)">ورودی</h2>
          <div>
            <label htmlFor="qr-text" className="text-sm text-(--text-muted)">
              متن یا URL
            </label>
            <textarea
              id="qr-text"
              {...localControlProps}
              dir="auto"
              rows={3}
              value={text}
              onChange={(event) => changeText(event.currentTarget.value)}
              placeholder="https://example.com یا متن دلخواه"
              aria-describedby="qr-limit"
              aria-invalid={tooLarge || undefined}
              className="input-field w-full mt-1"
            />
            <p id="qr-limit" className="text-xs leading-6 text-(--text-muted)">
              {bytes ? `${bytes.length.toLocaleString('fa-IR')} از ` : 'بیش از '}۲۳۳۱ بایت با
              کدگذاری UTF-8. فاصله‌های ابتدا و انتهای متن حفظ می‌شوند.
            </p>
          </div>
          <div className="text-center text-xs text-(--text-muted)">یا</div>
          <div className="space-y-2">
            <input
              ref={fileInput}
              {...localControlProps}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) {
                  void selectImage(file);
                }
              }}
              aria-label="انتخاب تصویر"
            />
            <Button
              type="button"
              onClick={() => fileInput.current?.click()}
              variant="secondary"
              className="w-full"
            >
              {source.kind === 'image' ? 'انتخاب تصویر جدید' : 'انتخاب تصویر'}
            </Button>
            <p className="text-sm leading-7 text-(--text-muted)">
              تصویر PNG، JPEG یا WebP همراه با اطلاعات نهفتهٔ فایل به صورت <bdi>Data URL</bdi> داخل
              کد قرار می‌گیرد. بعضی اسکنرها فقط متن آن را نشان می‌دهند. برای عکس بزرگ، نشانی وب آن
              را وارد کنید.
            </p>
          </div>
          {source.kind === 'reading' ? <p role="status">در حال بررسی تصویر…</p> : null}
          {source.kind === 'image' ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={source.url} alt="تصویر ورودی" className="w-full h-32 object-contain" />
              <Button type="button" variant="secondary" onClick={() => changeText('')}>
                حذف تصویر
              </Button>
            </div>
          ) : null}
          <div>
            <label className="text-sm text-(--text-muted)" htmlFor="qr-size">
              اندازه خروجی
            </label>
            <select
              id="qr-size"
              {...localControlProps}
              className="input-field w-full mt-1"
              value={size}
              onChange={(event) => {
                resetOutput();
                setSize(Number(event.currentTarget.value));
              }}
            >
              {[400, 800, 1200].map((side) => (
                <option key={side} value={side}>
                  {side.toLocaleString('fa-IR')} × {side.toLocaleString('fa-IR')} پیکسل
                </option>
              ))}
            </select>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-danger leading-7">
              {error}
            </p>
          ) : null}
          <Button
            {...localControlProps}
            type="button"
            onClick={generate}
            disabled={!canGenerate}
            className="w-full"
          >
            تولید QR Code
          </Button>
        </Card>
        <Card className="min-w-0 p-5 md:p-6 space-y-4 flex flex-col items-center justify-center">
          <h2 className="text-lg font-semibold text-(--text-primary)">خروجی</h2>
          {qr ? (
            <div className="w-full max-w-sm space-y-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR Code تولید شده" className="w-full h-auto mx-auto bg-white" />
              <Button type="button" onClick={download} className="w-full">
                دانلود QR Code
              </Button>
              <p className="text-sm text-(--text-muted)">
                پیش از چاپ یا اشتراک‌گذاری، فایل PNG را اسکن و محتوای آن را بررسی کنید.
              </p>
            </div>
          ) : (
            <div className="text-center text-sm text-(--text-muted) py-12">
              QR Code شما اینجا نمایش داده می‌شود
            </div>
          )}
        </Card>
      </ClientReadyForm>
    </div>
  );
}
