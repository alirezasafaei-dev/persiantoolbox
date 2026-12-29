/* eslint-disable-next-line spaced-comment -- TypeScript requires a triple slash for lib references. */
/// <reference lib="webworker" />

import { scaledSize } from '../utils/compression';
import type {
  ImageCompressionRequest,
  ImageCompressionResult,
  WorkerMessage,
} from '../types/image-tools';

const ctx = self as DedicatedWorkerGlobalScope;

const send = (message: WorkerMessage) => {
  if (message.type === 'result') {
    ctx.postMessage(message, [message.buffer]);
  } else {
    ctx.postMessage(message);
  }
};

ctx.onmessage = async ({ data }: MessageEvent<ImageCompressionRequest>) => {
  if (data.type !== 'compress') {
    return;
  }
  const { id, buffer, mimeType, outputType, quality, maxWidth, maxHeight, backgroundColor } = data;
  let bitmap: ImageBitmap | undefined;
  try {
    send({ id, type: 'progress', progress: 0.15 });
    bitmap = await createImageBitmap(new Blob([buffer], { type: mimeType }));
    const originalDimensions = { width: bitmap.width, height: bitmap.height };
    const { width, height } = scaledSize(bitmap.width, bitmap.height, maxWidth, maxHeight);
    send({ id, type: 'progress', progress: 0.4 });

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas unavailable');
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    if (outputType === 'image/jpeg') {
      context.fillStyle = backgroundColor ?? '#ffffff';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    bitmap = undefined;
    send({ id, type: 'progress', progress: 0.7 });
    const options =
      outputType === 'image/png'
        ? { type: outputType }
        : { type: outputType, quality: Math.min(1, Math.max(0.05, quality)) };
    const result = await canvas.convertToBlob(options);
    const message: ImageCompressionResult = {
      id,
      type: 'result',
      buffer: await result.arrayBuffer(),
      mimeType: result.type,
      width,
      height,
      originalDimensions,
    };
    send(message);
  } catch {
    send({
      id,
      type: 'error',
      message: 'پردازش تصویر ممکن نشد. یک فایل سالم یا فرمت دیگری انتخاب کنید.',
    });
  } finally {
    bitmap?.close();
  }
};
