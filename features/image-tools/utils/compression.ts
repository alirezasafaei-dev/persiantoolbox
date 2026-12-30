import { toEnglishDigits } from '@/shared/utils/numbers';
import { rasterMime } from '@/shared/utils/raster-image';
import type { ImageCompressionResult, ImageOutputFormat } from '../types/image-tools';

type Size = { width: number; height: number };
type Entry = { originalSize: number; result?: { size: number } };

export function completedTotals(items: readonly Entry[]) {
  const sums = { original: 0, compressed: 0, count: 0 };
  for (const item of items) {
    if (!item.result) {
      continue;
    }
    sums.original += item.originalSize;
    sums.compressed += item.result.size;
    sums.count++;
  }
  return sums;
}

export function changePercent(original: number, compressed: number) {
  return original > 0 ? ((compressed - original) / original) * 100 : 0;
}

export function parseMaxDimension(value: string) {
  const digits = toEnglishDigits(value.trim());
  if (!/^\d*$/.test(digits)) {
    return null;
  }
  const pixels = Number(digits);
  return Number.isSafeInteger(pixels) ? pixels : null;
}

export function scaledSize(width: number, height: number, maxWidth?: number, maxHeight?: number) {
  const scale = Math.min(1, maxWidth ? maxWidth / width : 1, maxHeight ? maxHeight / height : 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function validateCompressionInput(buffer: ArrayBuffer, declared: string) {
  if (rasterMime(new Uint8Array(buffer)) !== declared) {
    throw new Error('محتوای فایل با فرمت تصویر سازگار نیست. یک تصویر سالم انتخاب کنید.');
  }
}

export function resolveOutputType(input: string, format: ImageOutputFormat) {
  if (format !== 'auto') {
    return format;
  }
  return input === 'image/png' ? 'image/png' : 'image/webp';
}

export function compressedFile(
  source: File,
  dimensions: Size | undefined,
  encoded: Pick<ImageCompressionResult, 'buffer' | 'mimeType' | 'width' | 'height'>,
  format: ImageOutputFormat,
): Blob {
  const type = resolveOutputType(source.type, format);
  if (encoded.mimeType !== type || rasterMime(new Uint8Array(encoded.buffer)) !== type) {
    throw new Error('خروجی مرورگر با فرمت تصویر درخواستی سازگار نیست. فرمت دیگری انتخاب کنید.');
  }
  if (
    format === 'auto' &&
    source.size <= encoded.buffer.byteLength &&
    dimensions?.width === encoded.width &&
    dimensions.height === encoded.height
  ) {
    return source;
  }
  return new Blob([encoded.buffer], { type });
}
