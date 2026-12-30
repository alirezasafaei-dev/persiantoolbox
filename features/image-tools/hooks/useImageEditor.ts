'use client';

import { useEffect, useRef, useState } from 'react';
import { decodeRaster, rasterMime } from '@/shared/utils/raster-image';

export type RasterFormat = NonNullable<ReturnType<typeof rasterMime>>;
const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
const pixelLimit = 32_000_000;

type Source = { file: File; url: string; image: HTMLImageElement };
type Result = {
  url: string;
  filename: string;
  size: number;
  width: number;
  height: number;
  notice?: string;
};
type Edit = {
  name: string;
  type: RasterFormat;
  quality?: number;
  width?: number;
  height?: number;
  draw: (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    signal: AbortSignal,
  ) => void | string | Promise<void | string>;
};

async function encode(canvas: HTMLCanvasElement, { type, quality }: Edit) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, type === 'image/png' ? undefined : quality),
  );
  if (
    !blob?.size ||
    blob.type !== type ||
    rasterMime(new Uint8Array(await blob.slice(0, 12).arrayBuffer())) !== type
  ) {
    throw new Error('ساخت تصویر با این فرمت ممکن نشد. فرمت دیگری را انتخاب کنید.');
  }
  return blob;
}

const message = (error: unknown, fallback: string) =>
  error instanceof Error && /^[آ-ی]/.test(error.message) ? error.message : fallback;

/** Selection and encoding have separate lifetimes. Editing never revives or cancels an input decode. */
export function useImageEditor(maxPixels = pixelLimit) {
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef('');
  const output = useRef('');
  const task = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      task.current?.abort();
      if (input.current) {
        URL.revokeObjectURL(input.current);
      }
      if (output.current) {
        URL.revokeObjectURL(output.current);
      }
      input.current = output.current = '';
    },
    [],
  );

  function invalidate() {
    task.current?.abort();
    task.current = null;
    if (output.current) {
      URL.revokeObjectURL(output.current);
    }
    output.current = '';
    setResult(null);
    setBusy(false);
    if (source) {
      setError('');
    }
  }
  function reset() {
    invalidate();
    if (input.current) {
      URL.revokeObjectURL(input.current);
    }
    input.current = '';
    setSource(null);
    setLoading(false);
    setError('');
  }
  async function select(file: File | undefined, onReady?: (img: HTMLImageElement) => void) {
    if (!file) {
      return;
    }
    reset();
    if (!file.type.startsWith('image/') || !file.size) {
      setError('یک فایل تصویری سالم انتخاب کنید.');
      return;
    }
    setLoading(true);
    let url = '';
    try {
      url = URL.createObjectURL(file);
      input.current = url;
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (input.current !== url) {
        return;
      }
      const container = rasterMime(bytes);
      if ((container !== null || Object.hasOwn(extensions, file.type)) && container !== file.type) {
        throw new Error('محتوای فایل با فرمت تصویر سازگار نیست. یک تصویر سالم انتخاب کنید.');
      }
      const image = await decodeRaster(url, maxPixels);
      if (input.current !== url) {
        return;
      }
      onReady?.(image);
      setSource({ file, image, url });
      setLoading(false);
    } catch (cause) {
      if (input.current !== url) {
        return;
      }
      reset();
      setError(
        cause instanceof RangeError
          ? `ابعاد تصویر بیشتر از سقف ${(maxPixels / 1_000_000).toLocaleString('fa-IR')} میلیون پیکسل است. تصویر کوچک‌تری انتخاب کنید.`
          : message(cause, 'تصویر خوانده نشد. یک فایل تصویری سالم انتخاب کنید.'),
      );
    }
  }
  async function render(edit: Edit) {
    if (!source || input.current !== source.url || task.current) {
      return;
    }
    invalidate();
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    setBusy(true);
    const canvas = document.createElement('canvas');
    try {
      const width = edit.width ?? source.image.naturalWidth;
      const height = edit.height ?? source.image.naturalHeight;
      if (
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width < 1 ||
        height < 1 ||
        width * height > pixelLimit
      ) {
        throw new Error('ابعاد خروجی مناسب نیست. اندازهٔ کوچک‌تری انتخاب کنید.');
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('مرورگر نمی‌تواند تصویر را در این اندازه پردازش کند.');
      }
      const notice = await edit.draw(ctx, source.image, signal);
      if (signal.aborted) {
        return;
      }
      const blob = await encode(canvas, edit);
      if (signal.aborted) {
        return;
      }
      const base = edit.name.replace(/[\u202a-\u202e\u2066-\u2069]/gu, '').trim();
      const name = base.length ? base : 'image';
      const filename = `${name}.${extensions[edit.type]}`;
      output.current = URL.createObjectURL(blob);
      setResult({
        url: output.current,
        filename,
        width,
        height,
        size: blob.size,
        ...(notice ? { notice } : {}),
      });
    } catch (cause) {
      if (!signal.aborted) {
        setError(
          message(cause, 'پردازش تصویر انجام نشد. تصویر کوچک‌تر یا فرمت دیگری انتخاب کنید.'),
        );
      }
    } finally {
      canvas.width = canvas.height = 0;
      if (!signal.aborted) {
        task.current = null;
        setBusy(false);
      }
    }
  }
  function download() {
    if (!result || result.url !== output.current) {
      return;
    }
    const link = document.createElement('a');
    link.href = result.url;
    link.download = result.filename;
    link.click();
  }
  return { source, select, loading, busy, error, result, render, invalidate, reset, download };
}
