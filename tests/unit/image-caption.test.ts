import { describe, expect, it } from 'vitest';
import { layoutCaption, type CaptionPosition } from '@/features/image-tools/utils/caption';

function context(width = 800, height = 600) {
  const fake = {
    canvas: { width, height },
    font: '',
    direction: 'inherit',
    textAlign: 'left',
    measureText(value: string) {
      const size = Number(/([0-9.]+)px/.exec(this.font)?.[1]);
      if (!size) throw new Error('font was not measured');
      const extent = Array.from(value).length * size * 0.58;
      return {
        width: extent,
        actualBoundingBoxLeft: extent / 2 + 1,
        actualBoundingBoxRight: extent / 2 + 1,
        actualBoundingBoxAscent: size * 0.83,
        actualBoundingBoxDescent: size * 0.26,
      };
    },
  };
  return fake as unknown as CanvasRenderingContext2D;
}
const sample =
  'آزمایش نمایش کامل نوشته در تصویر فارسی و انگلیسی QA-LOCAL-START with 123 numbers. پایان';
const relax = (value: string) => value.replace(/\s/gu, '');

describe('bounded bilingual image captions', () => {
  it('wraps mixed text without dropping a word or clipping the ink', () => {
    const ctx = context();
    const layout = layoutCaption(ctx, sample, 80, 'center', true);
    expect(layout.lines.length).toBeGreaterThan(1);
    expect(relax(layout.lines.map((line) => line.text).join(''))).toBe(relax(sample));
    for (const line of layout.lines) {
      const metrics = ctx.measureText(line.text);
      expect(line.y - metrics.actualBoundingBoxAscent).toBeGreaterThan(0);
      expect(line.y + metrics.actualBoundingBoxDescent).toBeLessThan(600);
      expect(metrics.width).toBeLessThan(800);
      expect(line.direction).toBe('rtl');
    }
  });
  it('respects top, bottom and explicit blank lines, switching direction by paragraph', () => {
    const label = 'آزمایش\n\nEnglish text\r\nپایان';
    const positions: CaptionPosition[] = ['top', 'center', 'bottom'];
    const rows = positions.map((position) => layoutCaption(context(), label, 40, position, true));
    const [top] = rows;
    expect(top?.lines.map((x) => x.text)).toEqual(['آزمایش', '', 'English text', 'پایان']);
    expect(top?.lines[0]?.direction).toBe('rtl');
    expect(top?.lines[2]?.direction).toBe('ltr');
    expect(top?.lines[3]?.direction).toBe('rtl');
    const y = rows.map((row) => row.lines[0]?.y ?? Number.NaN);
    expect(y[0]).toBeLessThan(y[1] ?? Number.NaN);
    expect(y[1]).toBeLessThan(y[2] ?? Number.NaN);
  });
  it('permits a bounded size adjustment only when enabled and rejects overflow', () => {
    const brief = 'one two three four five six seven eight';
    const short = () => context(800, 195);
    expect(() => layoutCaption(short(), brief, 72, 'top', false)).toThrow(/جا نمی‌شود/);
    const layout = layoutCaption(short(), brief, 72, 'top', true);
    expect(layout.size).toBeLessThan(72);
    expect(layout.size).toBeGreaterThanOrEqual(36);
    for (const raw of ['ABC'.repeat(500), `${'\n'.repeat(60)}پایان`, ' '.repeat(400)]) {
      expect(() => layoutCaption(context(), raw, 46, 'bottom', true)).toThrow();
    }
    for (const n of [0, -5, Infinity, Number.NaN, 10000]) {
      expect(() => layoutCaption(context(), 'کلمه', n, 'center', true)).toThrow();
    }
  });
  it('never splits an emoji or combining sequence in the middle of a grapheme', () => {
    const word = '👩🏽‍💻'.repeat(10);
    const layout = layoutCaption(context(800, 700), word, 50, 'center', false);
    expect(layout.lines.length).toBeGreaterThan(1);
    expect(layout.lines.map((l) => l.text).join('')).toBe(word);
    for (const line of layout.lines) expect(line.text.replaceAll('👩🏽‍💻', '')).toBe('');
  });
});
