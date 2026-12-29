export type CaptionPosition = 'top' | 'center' | 'bottom';
type Line = { text: string; direction: 'rtl' | 'ltr'; y: number };
const tooLarge = 'متن کامل در تصویر جا نمی‌شود. اندازهٔ قلم یا طول متن را کمتر کنید.';
const directionOf = (paragraph: string) => {
  const first = paragraph.match(/\p{L}/u)?.[0];
  return first && /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(first) ? 'rtl' : 'ltr';
};

function measureLayout(
  ctx: CanvasRenderingContext2D,
  paragraphs: string[],
  size: number,
  position: CaptionPosition,
) {
  const { width, height } = ctx.canvas;
  const padding = Math.max(2, Math.ceil(Math.min(width, height) * 0.035));
  const halfWidth = width / 2 - padding;
  const fontSize = (size * width) / 800;
  if (fontSize < 1) {
    return null;
  }
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const lines: Line[] = [];
  let ascent = fontSize * 0.83;
  let descent = fontSize * 0.27;
  const fits = (value: string) => {
    const m = ctx.measureText(value);
    return Math.max(m.width / 2, m.actualBoundingBoxLeft, m.actualBoundingBoxRight) <= halfWidth;
  };
  const push = (text: string, direction: Line['direction']) => {
    const m = ctx.measureText(text);
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
    lines.push({ text, direction, y: 0 });
  };
  for (const paragraph of paragraphs) {
    const direction = directionOf(paragraph);
    ctx.direction = direction;
    let current = '';
    for (const piece of paragraph.match(/\S+|\s+/gu) ?? []) {
      if (fits(current + piece)) {
        current += piece;
        continue;
      }
      if (current.trim()) {
        push(current.trimEnd(), direction);
      }
      current = piece.trimStart();
      if (fits(current)) {
        continue;
      }
      // Break unusually long words only at whole graphemes.
      if (typeof Intl.Segmenter !== 'function') {
        return null;
      }
      const segments = new Intl.Segmenter('fa', { granularity: 'grapheme' }).segment(current);
      current = '';
      for (const { segment } of segments) {
        if (!fits(current + segment)) {
          if (!current || !fits(segment)) {
            return null;
          }
          push(current, direction);
          current = '';
        }
        current += segment;
      }
    }
    push(current, direction);
  }
  const stride = ascent + descent + fontSize * 0.18;
  const blockHeight = stride * (lines.length - 1) + ascent + descent;
  if (!Number.isFinite(blockHeight) || blockHeight + 2 * padding > height) {
    return null;
  }
  let firstY = (height - blockHeight) / 2;
  if (position === 'top') {
    firstY = padding;
  }
  if (position === 'bottom') {
    firstY = height - padding - blockHeight;
  }
  for (const [i, line] of lines.entries()) {
    line.y = firstY + ascent + i * stride;
  }
  return { lines, size };
}

/** Font size uses the existing 800px-wide reference image scale. */
export function layoutCaption(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  position: CaptionPosition,
  allowFit: boolean,
) {
  if (!Number.isInteger(size) || size < 1 || size > 800) {
    throw new Error('اندازهٔ قلم باید عدد صحیحی از ۱ تا ۸۰۰ باشد.');
  }
  if (!text.trim()) {
    throw new Error('متن قابل نمایش وارد کنید.');
  }
  if (text.length > 1000) {
    throw new Error('متن بیش از ۱۰۰۰ نویسه است. لطفاً آن را کوتاه کنید.');
  }
  const paragraphs = text.split(/\r\n?|\n/);
  const layout = measureLayout(ctx, paragraphs, size, position);
  if (layout) {
    return layout;
  }
  if (!allowFit) {
    throw new Error(tooLarge);
  }
  let min = Math.ceil(size / 2);
  let max = size - 1;
  let best = null;
  while (min <= max) {
    const trial = Math.floor((min + max) / 2);
    const candidate = measureLayout(ctx, paragraphs, trial, position);
    if (candidate) {
      best = candidate;
      min = trial + 1;
    } else {
      max = trial - 1;
    }
  }
  if (!best) {
    throw new Error(tooLarge);
  }
  // Measuring smaller trials also changes the canvas font.
  ctx.font = `bold ${(best.size * ctx.canvas.width) / 800}px Arial, sans-serif`;
  return best;
}
