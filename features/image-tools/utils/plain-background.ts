type Pixels = Pick<ImageData, 'width' | 'height' | 'data'>;

export const PLAIN_PIXEL_LIMIT = 8_000_000;
const CHANNEL_TOLERANCE = 24;

function median(histogram: Uint32Array, count: number) {
  let remaining = Math.ceil(count / 2);
  for (let i = 0; i < histogram.length; i++) {
    remaining -= histogram[i] ?? 0;
    if (remaining <= 0) {
      return i;
    }
  }
  return 0;
}

/** Mutates a fresh canvas copy. Only a connected, opaque border color is removed. */
export async function clearPlainBackground({ width, height, data }: Pixels, signal: AbortSignal) {
  const size = width * height;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 2 ||
    height < 2 ||
    size > PLAIN_PIXEL_LIMIT ||
    data.length !== size * 4
  ) {
    throw new RangeError(
      'یک تصویر با حداقل ۲ پیکسل در هر ضلع و حداکثر ۸ میلیون پیکسل انتخاب کنید.',
    );
  }
  signal.throwIfAborted();

  const border = (visit: (index: number) => void) => {
    for (let x = 0; x < width; x++) {
      visit(x);
      visit(size - width + x);
    }
    for (let y = width; y < size - width; y += width) {
      visit(y);
      visit(y + width - 1);
    }
  };
  const red = new Uint32Array(256);
  const green = new Uint32Array(256);
  const blue = new Uint32Array(256);
  const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const record = (bins: Uint32Array, channel: number) => {
    bins[channel] = (bins[channel] ?? 0) + 1;
  };
  let opaque = 0;
  border((pixel) => {
    const i = pixel * 4;
    if (data[i + 3] !== 255) {
      return;
    }
    opaque++;
    record(red, bytes.getUint8(i));
    record(green, bytes.getUint8(i + 1));
    record(blue, bytes.getUint8(i + 2));
  });
  const required = (2 * width + 2 * height - 4) * 0.95;
  if (opaque < required) {
    throw new Error('لبه‌های تصویر شفاف است. عکسی با پس‌زمینهٔ یک‌دست و لبه‌های مات انتخاب کنید.');
  }
  const r = median(red, opaque);
  const g = median(green, opaque);
  const b = median(blue, opaque);
  const matches = (i: number) =>
    data[i + 3] === 255 &&
    Math.abs(bytes.getUint8(i) - r) <= CHANNEL_TOLERANCE &&
    Math.abs(bytes.getUint8(i + 1) - g) <= CHANNEL_TOLERANCE &&
    Math.abs(bytes.getUint8(i + 2) - b) <= CHANNEL_TOLERANCE;
  let matching = 0;
  border((pixel) => {
    if (matches(pixel * 4)) {
      matching++;
    }
  });
  if (matching < required) {
    throw new Error(
      'پس‌زمینه در لبه‌ها یک‌دست نیست. تصویری با حاشیهٔ تک‌رنگ و سوژهٔ دور از لبه انتخاب کنید.',
    );
  }

  // Clear on enqueue. The alpha byte doubles as a visited bit, so each index fits once.
  const queue = new Uint32Array(size);
  let end = 0;
  const enqueue = (pixel: number) => {
    const i = pixel * 4;
    if (!matches(i)) {
      return;
    }
    queue[end++] = pixel;
    data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
  };
  border(enqueue);
  for (let start = 0; start < end; start++) {
    if (start > 0 && start % 65536 === 0) {
      await new Promise<void>((resume) => setTimeout(resume, 0));
      signal.throwIfAborted();
    }
    const pixel = queue[start];
    if (pixel === undefined) {
      throw new RangeError('پردازش تصویر کامل نشد.');
    }
    const x = pixel % width;
    if (x > 0) {
      enqueue(pixel - 1);
    }
    if (x < width - 1) {
      enqueue(pixel + 1);
    }
    if (pixel >= width) {
      enqueue(pixel - width);
    }
    if (pixel < size - width) {
      enqueue(pixel + width);
    }
  }
  if (end === size) {
    throw new Error('سوژه از رنگ زمینه قابل تشخیص نیست. عکسی با تفاوت رنگ بیشتر انتخاب کنید.');
  }
}
