import { additionalDetails, displayDate, partyFields } from './details';
import { PDFDocument, rgb } from 'pdf-lib';
import { createInvoiceFont, finishInvoiceFonts } from '@/lib/invoice-tools/rtl-pdf';
import type { BusinessDocumentDraft, BusinessDocumentTotals, BusinessParty } from './types';
import { DISCLAIMER, WATERMARK_TEXT } from './types';
import { checkedAmounts, getDocumentTitle, toPersianDigits } from './calculations';

export async function createBusinessPdfBytes(
  draft: BusinessDocumentDraft,
  totals: BusinessDocumentTotals,
  options: { watermark?: boolean } = {},
): Promise<Uint8Array> {
  if (draft.items.length > 1000) {
    throw new Error('Too many document items');
  }
  const { lines, summary } = checkedAmounts(draft, totals);
  const doc = await PDFDocument.create();
  const load = async (weight: string) => {
    const response = await fetch(`/fonts/Vazirmatn-${weight}.ttf`);
    if (!response.ok) {
      throw new Error('Document font unavailable');
    }
    return new Uint8Array(await response.arrayBuffer());
  };
  const missing = new Set<string>();
  const regular = await createInvoiceFont(doc, await load('Regular'), (value) =>
    missing.add(value),
  );
  const bold = await createInvoiceFont(doc, await load('Bold'), (value) => missing.add(value));
  let page = doc.addPage([595, 842]);
  let y = 790;
  const blue = rgb(0.12, 0.22, 0.38);
  const decorate = () => {
    if (options.watermark) {
      regular.draw(page, WATERMARK_TEXT, {
        right: 545,
        y: 36,
        size: 10,
        color: rgb(0.65, 0.65, 0.65),
      });
    }
    regular.draw(page, toPersianDigits(String(doc.getPageCount())), { right: 52, y: 36, size: 9 });
  };
  const nextPage = () => {
    decorate();
    page = doc.addPage([595, 842]);
    y = 790;
  };
  const ensure = (height: number) => {
    if (y - height < 65) {
      nextPage();
    }
  };
  const text = (value: string, size = 11, strong = false) => {
    const font = strong ? bold : regular;
    for (const line of font.wrap(value, 495, size)) {
      ensure(size + 7);
      font.draw(page, line, { right: 545, y, size, color: strong ? blue : rgb(0.08, 0.08, 0.08) });
      y -= size + 7;
    }
  };
  const titleSize = 20;
  if (draft.logoDataUrl) {
    // Only embedded image data is accepted; never fetch a user document/logo URL.
    if (!/^data:image\/(?:png|jpe?g);base64,/i.test(draft.logoDataUrl)) {
      throw new Error('Unsupported document logo');
    }
    const logo = /^data:image\/png;base64,/i.test(draft.logoDataUrl)
      ? await doc.embedPng(draft.logoDataUrl)
      : await doc.embedJpg(draft.logoDataUrl);
    const scale = Math.min(150 / logo.width, 50 / logo.height);
    page.drawImage(logo, {
      x: 545 - logo.width * scale,
      y: y - logo.height * scale,
      width: logo.width * scale,
      height: logo.height * scale,
    });
    // draw() takes a baseline. Reserve the title height plus clear space below the image.
    y -= logo.height * scale + titleSize + 6;
  }
  text(getDocumentTitle(draft.documentType), titleSize, true);
  if (draft.documentNumber) {
    text(`شماره: ${draft.documentNumber}`);
  }
  const date = displayDate(draft.documentDate);
  if (date) {
    text(`تاریخ: ${date}`);
  }
  const party = (value: BusinessParty, label: string) => {
    y -= 10;
    text(label, 13, true);
    text(value.name);
    for (const [key, title] of partyFields) {
      if (value[key]) {
        text(`${title}: ${value[key]}`);
      }
    }
  };
  party(draft.seller, draft.documentType === 'receipt' ? 'دریافت‌کننده' : 'فروشنده');
  party(draft.buyer, draft.documentType === 'receipt' ? 'پرداخت‌کننده' : 'خریدار');
  y -= 12;
  // Columns are declared in logical RTL order, with fixed content bounds.
  const columns = [
    { title: 'ردیف', right: 545, width: 28 },
    { title: 'شرح', right: 509, width: 152 },
    { title: 'واحد', right: 349, width: 40 },
    { title: 'تعداد', right: 301, width: 40 },
    { title: 'قیمت واحد', right: 253, width: 92 },
    { title: 'جمع', right: 153, width: 103 },
  ];
  const header = () => {
    ensure(40);
    for (const col of columns) {
      bold.draw(page, col.title, { right: col.right, y, size: 9, color: blue });
    }
    y -= 18;
    page.drawLine({
      start: { x: 50, y: y + 8 },
      end: { x: 545, y: y + 8 },
      thickness: 0.5,
      color: rgb(0.7, 0.7, 0.7),
    });
  };
  header();
  for (const [index, { item, quantity, unitPrice, amount }] of lines.entries()) {
    const values = [
      toPersianDigits(String(index + 1)),
      item.description,
      item.unit ?? '-',
      quantity,
      unitPrice,
      amount,
    ];
    const cells = columns.map((col, i) => regular.wrap(values[i] ?? '', col.width, 9));
    const count = Math.max(1, ...cells.map((lines) => lines.length));
    if (count * 16 < 650 && y - count * 16 < 65) {
      nextPage();
      header();
    }
    for (let line = 0; line < count; line++) {
      if (y - 16 < 65) {
        nextPage();
        header();
      }
      for (const [i, col] of columns.entries()) {
        const value = cells[i]?.[line];
        if (value) {
          regular.draw(page, value, { right: col.right, y, size: 9 });
        }
      }
      y -= 16;
    }
    y -= 5;
  }
  y -= 12;
  const sizes = { subtotal: 12, grandTotal: 14, discountAmount: 11, taxAmount: 11 };
  const rows = summary.map(({ key, label, value }) => ({
    content: `${label}: ${value}`,
    size: sizes[key],
    strong: key === 'grandTotal' || key === 'subtotal',
  }));
  const summaryHeight = rows.reduce(
    (height, { content, size, strong }) =>
      height + (strong ? bold : regular).wrap(content, 495, size).length * (size + 7),
    0,
  );
  // Ordinary totals remain together. Oversized blocks still use per-line pagination.
  ensure(Math.min(summaryHeight, 725));
  for (const { content, size, strong } of rows) {
    text(content, size, strong);
  }
  for (const { label, value } of additionalDetails(draft)) {
    text(`${label}: ${value}`);
  }
  if (draft.notes) {
    y -= 12;
    text('توضیحات', 12, true);
    text(draft.notes);
  }
  if (draft.footer) {
    y -= 12;
    text(draft.footer, 10);
  }
  y -= 18;
  text(DISCLAIMER, 8);
  decorate();
  await finishInvoiceFonts(doc, [regular, bold]);
  if (missing.size) {
    throw new Error('Document contains unsupported characters');
  }
  return doc.save();
}
