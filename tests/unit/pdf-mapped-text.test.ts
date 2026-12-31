import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { expect, it } from 'vitest';
import { createInvoiceFont, finishInvoiceFonts } from '@/lib/invoice-tools/rtl-pdf';
import { createPdfTextLines } from '@/features/pdf-tools/text-lines';

it('recovers mapped Persian word joins and both label positions in an RTL paragraph', async () => {
  const cases = [
    'نشانی qa@example.invalid',
    'qa@example.invalid نشانی',
    'ایمیل support@example.invalid',
    'support@example.invalid ایمیل',
    'شماره QA-1234567890123',
    'QA-1234567890123 شماره',
    'پنج‌شنبه با نیم‌فاصله',
    'پنجشنبه با نیمفاصله',
    'نشانی mail@example.invalid و پایان',
    'کد (QA-007) تأیید شد.',
  ];
  const doc = await PDFDocument.create();
  const font = await createInvoiceFont(
    doc,
    Uint8Array.from(readFileSync('public/fonts/Vazirmatn-Regular.ttf')),
  );
  const page = doc.addPage([600, 800]);
  cases.forEach((line, i) => font.draw(page, line, { right: 548, y: 748 - i * 64, size: 21 }));
  await finishInvoiceFonts(doc, [font]);
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const previous = GlobalWorkerOptions.workerSrc;
  // The shipped text worker is built from the patched, non-legacy worker source.
  GlobalWorkerOptions.workerSrc = pathToFileURL(
    createRequire(import.meta.url).resolve('pdfjs-dist/build/pdf.worker.mjs'),
  ).href;
  const loading = getDocument({
    data: await doc.save(),
    isEvalSupported: false,
    stopAtErrors: true,
    useSystemFonts: false,
  });
  try {
    const pdf = await loading.promise;
    const first = await pdf.getPage(1);
    const { items } = await first.getTextContent({ includeMarkedContent: true });
    const lines: string[] = [];
    const collector = createPdfTextLines((line) => lines.push(line.text));
    items.forEach(collector.push);
    collector.endLine();
    expect(lines).toEqual(cases);
  } finally {
    GlobalWorkerOptions.workerSrc = previous;
    await loading.destroy();
  }
});

function row(
  str: string,
  mappedVisual: string,
  y: number,
  right = 500,
  dir = 'ltr',
): TextItem & { mappedVisual: string } {
  return {
    str,
    dir,
    mappedVisual,
    transform: [20, 0, 0, 20, right - 150, y],
    width: 150,
    height: 20,
    hasEOL: true,
    fontName: 'f1',
  };
}
const a = row('پاراگراف فارسی', 'یسراف فارگاراپ', 300, 500, 'rtl');
const b = row('نمونه دیگر', 'رگید هنومن', 270, 500, 'rtl');
const mixed = row('QA-1234567890123 شماره', 'QA-1234567890123 هرامش', 240);
function read(items: TextItem[]) {
  const result: string[] = [];
  const reader = createPdfTextLines((line) => result.push(line.text));
  items.forEach(reader.push);
  reader.endLine();
  return result;
}

it('uses complete matching RTL lines as context even after the ambiguous line', () => {
  expect(read([mixed, a, b])).toEqual(['شماره QA-1234567890123', a.str, b.str]);
  expect(read([a, b, { ...mixed, mappedVisual: 'QA-1234567890123 هرامش\u202e' }])).toEqual([
    a.str,
    b.str,
    mixed.str,
  ]);
  expect(read([{ ...a, dir: 'ltr' }, b, mixed])).toEqual([a.str, b.str, mixed.str]);
  expect(read([a, b, { ...mixed, hasEOL: false }, row('۱', '۱', 240, 670, 'rtl')]).at(-1)).toBe(
    `${mixed.str} ۱`,
  );
  const rows = Array.from({ length: 300 }, (_, i) =>
    row('ورودی', 'یدورو', 200 - i * 30, 500, 'rtl'),
  );
  expect(read([mixed, ...rows])).toEqual([mixed.str, ...rows.map((r) => r.str)]);
});

it('keeps a marked page on the original collector path', () => {
  const result: string[] = [];
  const reader = createPdfTextLines((line) => result.push(line.text));
  reader.push(a);
  reader.push(b);
  reader.push({ type: 'beginMarkedContent', id: 'source' });
  reader.push(mixed);
  reader.push({ type: 'endMarkedContent', id: '' });
  reader.endLine();
  expect(result).toEqual([a.str, b.str, mixed.str]);
});

it('leaves isolated, ambiguous, tilted, split and mismatching text intact', () => {
  for (const items of [
    [mixed],
    [a, mixed],
    [a, b, { ...mixed, fontName: 'f2' }],
    [a, b, row(mixed.str, mixed.mappedVisual, 240, 430)],
    [a, b, { ...mixed, transform: [0, 20, -20, 0, 350, 240] }],
    [a, b, { ...mixed, mappedVisual: 'QA-1234567890124 هرامش' }],
    [a, b, row('شماره 1234567890123', 'هرامش 1234567890123', 240)],
    [a, b, row('qa@example.invalid شماره دیگر', 'qa@example.invalid رگید هرامش', 240)],
    [a, b, row('An English sentence', 'An English sentence', 210), mixed],
  ]) {
    expect(read(items)).toEqual(items.map((item) => item.str));
  }
  const adjacent = read([a, b, { ...mixed, hasEOL: false }, row('suffix', 'suffix', 240, 670)]);
  expect(adjacent.at(-1)).toBe(`${mixed.str} suffix`);
});
it('accepts only join controls between matching Persian letters', () => {
  const original = 'نیمفاصله';
  const glyphs = [
    'هلصاف‌مین',
    'هلصاف‌مین‌',
    '‌هلصافمین',
    'هلصاف‌میت',
    'هلصاف\u202eمین',
    'هلصاف‌‌مین',
    'هلصاف‌مین۱',
  ];
  expect(read(glyphs.map((g, i) => row(original, g, 400 - 25 * i, 500, 'rtl')))).toEqual([
    'نیم‌فاصله',
    ...glyphs.slice(1).map(() => original),
  ]);
});
