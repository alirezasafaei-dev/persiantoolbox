import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useImageToolsWorker } from '@/features/image-tools/hooks/useImageToolsWorker';
import {
  changePercent,
  completedTotals,
  compressedFile,
  parseMaxDimension,
  resolveOutputType,
  scaledSize,
  validateCompressionInput,
} from '@/features/image-tools/utils/compression';

const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82);
const jpg = Uint8Array.of(255, 216, 255, 225, 0, 12, 69, 120, 105, 102, 0, 0);
const webp = Uint8Array.of(82, 73, 70, 70, 25, 0, 0, 0, 87, 69, 66, 80);
const original = new File([png], 'source.png', { type: 'image/png' });
const output = {
  type: 'result' as const,
  id: 'qa',
  buffer: png.buffer,
  mimeType: 'image/png',
  width: 10,
  height: 8,
};
const dims = { width: 10, height: 8 };

describe('image compression integrity', () => {
  it('counts completed files only, including signed growth and reductions', () => {
    const entries = [
      { originalSize: 3700, result: { size: 17400 } },
      { originalSize: 50000 },
      { originalSize: 198, result: { size: 617 } },
    ];
    const totals = completedTotals(entries);
    expect(totals.original).toBe(3898);
    expect(totals.compressed).toBe(18017);
    expect(totals.count).toBe(2);
    expect(changePercent(totals.original, totals.compressed)).toBeCloseTo(362.211, 2);
    expect(changePercent(100, 75)).toBe(-25);
    expect(changePercent(800, 800)).toBe(0);
    expect(changePercent(0, 0)).toBe(0);
    expect(completedTotals([{ originalSize: 90 }])).toMatchObject({
      original: 0,
      compressed: 0,
      count: 0,
    });
  });

  it.each([
    ['', 0],
    ['۰', 0],
    [' ٢۴۰ ', 240],
    ['00200', 200],
    ['12px', null],
    ['-9', null],
    ['۱۲٫۳', null],
    ['1e2', null],
    ['۹'.repeat(22), null],
  ] as const)('validates the entire dimension %s', (raw, expected) =>
    expect(parseMaxDimension(raw)).toBe(expected),
  );

  it('limits both edges while preserving at least one pixel and never upscales', () => {
    expect(scaledSize(800, 600, 200, 200)).toEqual({ width: 200, height: 150 });
    expect(scaledSize(1, 3700, 1, 1)).toEqual({ width: 1, height: 1 });
    expect(scaledSize(501, 1, 20, 20)).toEqual({ width: 20, height: 1 });
    expect(scaledSize(230, 440, 2048, 2048)).toEqual({ width: 230, height: 440 });
    expect(scaledSize(34, 12)).toEqual({ width: 34, height: 12 });
  });

  it('checks original headers and requested format before offering any download', () => {
    for (const [type, raw] of [
      ['image/png', png],
      ['image/jpeg', jpg],
      ['image/webp', webp],
    ] as const) {
      expect(() => validateCompressionInput(raw.buffer, type)).not.toThrow();
      expect(() => validateCompressionInput(raw.buffer, 'image/gif')).toThrow();
      expect(resolveOutputType(type, 'auto')).toBe(
        type === 'image/png' ? 'image/png' : 'image/webp',
      );
      expect(resolveOutputType(type, 'image/jpeg')).toBe('image/jpeg');
      const file = compressedFile(
        original,
        dims,
        { ...output, buffer: raw.buffer, mimeType: type },
        type,
      );
      expect(file.type).toBe(type);
      expect(file.size).toBe(raw.length);
      expect(file).not.toBe(original);
    }
    expect(() => validateCompressionInput(new ArrayBuffer(900), 'image/png')).toThrow(/تصویر/);
    expect(() => validateCompressionInput(jpg.buffer, 'image/png')).toThrow();
    expect(() => compressedFile(original, dims, output, 'image/jpeg')).toThrow();
    expect(() =>
      compressedFile(original, dims, { ...output, buffer: jpg.buffer }, 'auto'),
    ).toThrow();
    expect(() =>
      compressedFile(original, dims, { ...output, mimeType: 'image/jpeg' }, 'image/jpeg'),
    ).toThrow();
    expect(() =>
      compressedFile(original, dims, { ...output, buffer: new ArrayBuffer(0) }, 'auto'),
    ).toThrow();
  });

  it('only offers the smaller original when automatic settings left the dimensions intact', () => {
    const expanded = { ...output, buffer: Uint8Array.from([...png, ...png]).buffer };
    expect(compressedFile(original, dims, expanded, 'auto')).toBe(original);
    expect(compressedFile(original, dims, output, 'auto')).toBe(original);
    expect(compressedFile(original, dims, expanded, 'image/png')).not.toBe(original);
    expect(compressedFile(original, undefined, expanded, 'auto')).not.toBe(original);
    expect(compressedFile(original, dims, { ...expanded, height: 7 }, 'auto')).not.toBe(original);
    expect(compressedFile(original, dims, { ...expanded, width: 9 }, 'auto')).not.toBe(original);
    const bigger = new File([png, png, png], 'large.png', { type: 'image/png' });
    expect(compressedFile(bigger, dims, expanded, 'auto').size).toBe(32);
  });
});
describe('worker failure and cleanup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps unrelated worker diagnostics out of image errors', async () => {
    vi.stubGlobal('OffscreenCanvas', class {});
    vi.stubGlobal(
      'Worker',
      class {
        terminate = vi.fn();
        onmessage?: (event: MessageEvent) => void;
        postMessage({ id }: { id: string }) {
          this.onmessage?.(
            new MessageEvent('message', { data: { type: 'error', id, message: 'PDF failed' } }),
          );
        }
      },
    );
    const { result, unmount } = renderHook(useImageToolsWorker);
    expect(result.current.mode).toBe('worker');
    await expect(
      result.current.compress({
        buffer: png.slice().buffer,
        mimeType: 'image/png',
        outputType: 'image/png',
        quality: 0.85,
      }),
    ).rejects.toThrow('پردازش تصویر ممکن نشد. یک فایل سالم یا فرمت دیگری انتخاب کنید.');
    unmount();
  });

  it('rejects all active work when the worker fails and switches future requests to the browser', async () => {
    let failed!: (event: ErrorEvent) => void;
    const terminate = vi.fn();
    const postMessage = vi.fn();
    vi.stubGlobal('OffscreenCanvas', class {});
    vi.stubGlobal(
      'Worker',
      class {
        terminate = terminate;
        postMessage = postMessage;
        set onerror(handler: (event: ErrorEvent) => void) {
          failed = handler;
        }
      },
    );
    const { result, unmount } = renderHook(useImageToolsWorker);
    expect(result.current.mode).toBe('worker');
    const request = {
      buffer: png.slice().buffer,
      mimeType: 'image/png',
      outputType: 'image/png',
      quality: 0.85,
    };
    const active = [
      result.current.compress(request),
      result.current.compress({ ...request, buffer: png.slice().buffer }),
    ];
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(typeof failed).toBe('function');
    const handlers = Promise.all(active.map((p) => expect(p).rejects.toThrow(/تصویر/)));
    await act(async () => {
      failed(new ErrorEvent('error', { message: 'synthetic native failure' }));
      await handlers;
    });
    expect(result.current.mode).toBe('main');
    expect(terminate).toHaveBeenCalled();
    unmount();
  });
});
