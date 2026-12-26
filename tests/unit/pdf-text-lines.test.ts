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
  it('keeps PDF.js runs intact in a visual line with Persian glyphs, Latin and split digits', () => {
    const visual = [
      '۱',
      '۲',
      '٬',
      '۳',
      '۴',
      '۵',
      ' ',
      'ره',
      'ﺎ',
      'ﻤ',
      'ﺷ',
      ' ',
      'و',
      ' ',
      'AB-123',
      ' ',
      'ی',
      'ﺮ',
      'ی',
      'گ',
      'ﯿ',
      'پ',
      ' ',
      'د',
      'ک',
    ];
    expect(collect(visual.map((value, i) => item(value, i * 10, 10)))).toEqual([
      { text: 'کد پیگیری AB-123 و شماره ۱۲٬۳۴۵', rtl: true },
    ]);
  });
  it('reorders only visually positioned fragments and retains the actual writing direction', () => {
    const visual = ['.', 'ﺖ', 'ﺳ', 'ا', ' ', 'ﻦ', 'ای'];
    const expected = [{ text: 'این است.', rtl: true }];
    expect(collect(visual.map((value, i) => item(value, i * 10, 10)))).toEqual(expected);
    expect(collect(visual.map((value, i) => item(value, i * 10, 10)).reverse())).toEqual(expected);
    expect(collect([item('۱', 0, 10), item('۲', 10, 10), item('۳', 20, 10)])).toEqual([
      { text: '۱۲۳', rtl: false },
    ]);
    expect(collect([item('کد', 0, 20), item(' ', 20, 5), item('test-32', 25, 55)])).toEqual([
      { text: 'کد test-32', rtl: true },
    ]);
  });
  it('accepts equivalent glyphs and joins, but never changes a visible amount to another value', () => {
    const lines: PdfTextLine[] = [];
    const reader = createPdfTextLines((line) => lines.push(line));
    const mark = (actualText: string) => {
      const begin = { type: 'beginMarkedContentProps', id: '', actualText };
      reader.push(begin);
    };
    const close = () => reader.push({ type: 'endMarkedContent', id: '' });
    mark('۳');
    reader.push(item('٣', 0, 10));
    close();
    mark('۹');
    reader.push(item('٢', 10, 10));
    close();
    mark('مبلغ دلخواه');
    reader.push(item('۱', 20, 10, 100, true));
    close();
    reader.push(item('نیم', 80, 20));
    mark('\u200c');
    close();
    reader.push(item('فاصله', 40, 40));
    reader.endLine();
    expect(lines).toEqual([
      { text: '۳٢۱', rtl: false },
      { text: 'نیم‌فاصله', rtl: true },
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
