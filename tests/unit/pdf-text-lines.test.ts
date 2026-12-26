import { describe, expect, it } from 'vitest';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { createPdfTextLines, type PdfTextLine } from '@/features/pdf-tools/text-lines';

function item(str: string, x: number, width: number, y = 100, hasEOL = false): TextItem {
  return {
    str,
    dir: /[\u0600-\u06ff\ufb50-\ufefc]/.test(str) ? 'rtl' : 'ltr',
    transform: [20, 0, 0, 20, x, y],
    width,
    height: 20,
    hasEOL,
    fontName: 'f1',
  };
}

function collect(items: TextItem[]): PdfTextLine[] {
  const lines: PdfTextLine[] = [];
  const reader = createPdfTextLines((line) => lines.push(line));
  items.forEach(reader.push);
  reader.endLine();
  return lines;
}

describe('PDF text segments', () => {
  it('joins real Persian glyphs by advances and preserves spaces and punctuation', () => {
    const line = collect([
      item('ا', 384.2, 4.8),
      item('ﯾ', 378.3, 6),
      item('ﻦ', 363.7, 14.6),
      item('ﯾ', 352.5, 6),
      item('ک', 333, 19.5),
      item('آ', 323.1, 4.7),
      item('ز', 315.7, 7.3),
      item('ﻣ', 306, 10.5),
      item('ﻮ', 296.6, 9.4),
      item('ن', 282.9, 13.7),
      item('ﻓ', 268.8, 8.9),
      item('ﺎ', 262.9, 5.8),
      item('ر', 255.6, 7.3),
      item('ﺳ', 239.9, 15.7),
      item('ی', 225.2, 14.7),
      item('ا', 215.2, 4.8),
      item('ﺳ', 199.6, 15.7),
      item('ﺖ', 177.7, 21.9),
      item('.', 172.3, 5.4, 100, true),
    ]);
    expect(line).toEqual([{ text: 'این یک آزمون فارسی است.', rtl: true }]);
  });
  it('reorders a numerically suffixed RTL label stored as separate visual runs', () => {
    expect(
      collect([item('۱۲۳۴۵', 20, 53), item(' ', 73, 5), item('شماره پرونده:', 78, 107)]),
    ).toEqual([{ text: 'شماره پرونده: ۱۲۳۴۵', rtl: true }]);
    expect(collect([item('۱۲۳۴۵', 170, 53), item('شماره پرونده:', 54, 107)])).toEqual([
      { text: '۱۲۳۴۵ شماره پرونده:', rtl: true },
    ]);
  });
  it('keeps already logical mixed text, numeric separators and explicit whitespace', () => {
    expect(
      collect([
        item('شماره پرونده', 240, 110),
        item(':', 235, 5),
        item('۱۲٬۳۴۵', 170, 60),
        item('', 0, 0, 50, true),
        item('English', 0, 70, 50),
        item(' ', 70, 5, 50),
        item('QA', 75, 28, 50),
        item(' 123', 103, 38, 50),
      ]),
    ).toEqual([
      { text: 'شماره پرونده: ۱۲٬۳۴۵', rtl: true },
      { text: 'English QA 123', rtl: false },
    ]);
  });
  it('keeps line boundaries when coordinates change and word gaps are absent', () => {
    expect(
      collect([
        item('foo', 0, 30),
        item('bar', 30, 30),
        item('baz', 65, 31),
        item('new line', 3, 63, 87),
      ]),
    ).toEqual([
      { text: 'foobar baz', rtl: false },
      { text: 'new line', rtl: false },
    ]);
  });
  it('uses the transformed baseline for rotated text', () => {
    const vertical = (str: string, x: number, y: number, width: number) => ({
      ...item(str, x, width, y),
      transform: [0, 20, -20, 0, x, y],
    });
    expect(
      collect([
        vertical('one', 20, 10, 30),
        vertical('two', 20, 46, 30),
        vertical('next', 32, 10, 35),
      ]),
    ).toEqual([
      { text: 'one two', rtl: false },
      { text: 'next', rtl: false },
    ]);
  });
});
