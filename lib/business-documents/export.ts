import { additionalDetails, displayDate, embeddedLogo, totalLabel } from './details';
import { wordTextRuns } from '@/lib/document-docx/text-runs';
import {
  Document,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  convertInchesToTwip,
  Table,
  TableRow,
  TableCell,
  TableLayoutType,
  WidthType,
  type IParagraphOptions,
} from 'docx';
import type { BusinessDocumentDraft, BusinessDocumentTotals } from './types';
import { DISCLAIMER } from './types';
import { formatCurrency, toPersianDigits, getDocumentTitle } from './calculations';

function rtlParagraph(options: IParagraphOptions): Paragraph {
  return new Paragraph({ bidirectional: true, alignment: AlignmentType.START, ...options });
}

function descriptionRuns(text: string): TextRun[] {
  // Keep Latin names and numbers LTR within the Persian paragraph.
  return text
    .split(/([A-Za-z0-9]+(?:[ ._-][A-Za-z0-9]+)*)/g)
    .filter(Boolean)
    .map((part) => new TextRun({ text: part, size: 18, rightToLeft: !/^[A-Za-z0-9]/.test(part) }));
}

export function exportAsHtml(htmlContent: string, filename: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.html') ? filename : `${filename}.html`;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function exportAsPrintableHtml(htmlContent: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  }
}

export async function downloadPdf(
  draft: BusinessDocumentDraft,
  totals: BusinessDocumentTotals,
  filename: string,
  options: { watermark?: boolean } = {},
): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('PDF export requires a browser');
  }
  const { createBusinessPdfBytes } = await import('./pdf');
  const bytes = await createBusinessPdfBytes(draft, totals, options);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
function makeDocxPartyInfo(party: BusinessDocumentDraft['seller'], label: string): Paragraph[] {
  const rows = [
    rtlParagraph({
      children: wordTextRuns(label, { bold: true, size: 22 }),
      spacing: { before: 200, after: 100 },
    }),
    rtlParagraph({ children: wordTextRuns(party.name, { size: 20 }), spacing: { after: 40 } }),
  ];
  for (const [field, title] of [
    ['nationalId', 'کد ملی'],
    ['registrationNo', 'شماره ثبت'],
    ['economicCode', 'کد اقتصادی'],
    ['phone', 'تلفن'],
    ['email', 'ایمیل'],
    ['address', 'آدرس'],
  ] as const) {
    const value = party[field];
    if (value) {
      rows.push(
        rtlParagraph({
          children: wordTextRuns(
            `${title}: ${field === 'email' || field === 'address' ? value : toPersianDigits(value)}`,
            { size: 18 },
          ),
          spacing: { after: 40 },
        }),
      );
    }
  }
  return rows;
}

export async function downloadDocx(
  draft: BusinessDocumentDraft,
  totals: BusinessDocumentTotals,
  filename: string,
): Promise<void> {
  const docTitle = getDocumentTitle(draft.documentType);
  const docNumber = draft.documentNumber ?? '';
  const docDate = displayDate(draft.documentDate);

  const sectionChildren: Array<Paragraph | Table> = [];
  if (draft.logoDataUrl) {
    const logo = embeddedLogo(draft.logoDataUrl);
    if (!logo) {
      throw new Error('Unsupported document logo');
    }
    const image = new Image();
    image.src = logo;
    await image.decode();
    const scale = Math.min(180 / image.naturalWidth, 65 / image.naturalHeight, 1);
    sectionChildren.push(
      rtlParagraph({
        children: [
          new ImageRun({
            type: /^data:image\/png/i.test(logo) ? 'png' : 'jpg',
            data: Uint8Array.from(atob(logo.slice(logo.indexOf(',') + 1)), (c) => c.charCodeAt(0)),
            transformation: {
              width: Math.max(1, Math.round(image.naturalWidth * scale)),
              height: Math.max(1, Math.round(image.naturalHeight * scale)),
            },
          }),
        ],
      }),
    );
  }

  sectionChildren.push(
    rtlParagraph({
      children: [new TextRun({ text: docTitle, bold: true, size: 32 })],
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 100 },
    }),
  );

  sectionChildren.push(
    rtlParagraph({
      children: wordTextRuns(`شماره: ${toPersianDigits(docNumber)}  |  تاریخ: ${docDate}`, {
        size: 18,
        color: '666666',
      }),
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
    }),
  );

  sectionChildren.push(
    ...makeDocxPartyInfo(
      draft.seller,
      draft.documentType === 'receipt' ? 'دریافت‌کننده' : 'فروشنده',
    ),
  );
  sectionChildren.push(
    ...makeDocxPartyInfo(draft.buyer, draft.documentType === 'receipt' ? 'پرداخت‌کننده' : 'خریدار'),
  );

  // One shared DXA grid prevents Word from reconciling conflicting cell widths.
  const columnWidths: [number, number, number, number, number, number] = [
    600, 2400, 800, 700, 1550, 1550,
  ];
  const headerLabels = ['ردیف', 'شرح', 'واحد', 'تعداد', 'قیمت واحد', 'جمع'] as const;
  const headerRow = new TableRow({
    children: columnWidths.map(
      (width, index) =>
        new TableCell({
          children: [
            rtlParagraph({
              children: [
                new TextRun({
                  text: headerLabels[index as 0 | 1 | 2 | 3 | 4 | 5],
                  bold: true,
                  size: 18,
                  color: 'FFFFFF',
                }),
              ],
              alignment: AlignmentType.CENTER,
            }),
          ],
          shading: { fill: '1e293b' },
          width: { size: width, type: WidthType.DXA },
        }),
    ),
  });
  const itemRows = draft.items.map(
    (item, idx) =>
      new TableRow({
        children: [
          new TableCell({
            children: [
              rtlParagraph({
                children: [new TextRun({ text: toPersianDigits(String(idx + 1)), size: 18 })],
                alignment: AlignmentType.CENTER,
              }),
            ],
            width: { size: columnWidths[0], type: WidthType.DXA },
          }),
          new TableCell({
            children: [rtlParagraph({ children: descriptionRuns(item.description) })],
            width: { size: columnWidths[1], type: WidthType.DXA },
          }),
          new TableCell({
            children: [
              rtlParagraph({
                children: [new TextRun({ text: item.unit ?? '-', size: 18 })],
                alignment: AlignmentType.CENTER,
              }),
            ],
            width: { size: columnWidths[2], type: WidthType.DXA },
          }),
          new TableCell({
            children: [
              rtlParagraph({
                children: [new TextRun({ text: toPersianDigits(String(item.quantity)), size: 18 })],
                alignment: AlignmentType.CENTER,
              }),
            ],
            width: { size: columnWidths[3], type: WidthType.DXA },
          }),
          new TableCell({
            children: [
              rtlParagraph({
                children: [new TextRun({ text: formatCurrency(item.unitPrice), size: 18 })],
                alignment: AlignmentType.CENTER,
              }),
            ],
            width: { size: columnWidths[4], type: WidthType.DXA },
          }),
          new TableCell({
            children: [
              rtlParagraph({
                children: [
                  new TextRun({ text: formatCurrency(item.quantity * item.unitPrice), size: 18 }),
                ],
                alignment: AlignmentType.CENTER,
              }),
            ],
            width: { size: columnWidths[5], type: WidthType.DXA },
          }),
        ],
      }),
  );

  sectionChildren.push(
    rtlParagraph({
      children: [new TextRun({ text: 'ردیف کالاها/خدمات', bold: true, size: 22 })],
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 300, after: 100 },
    }),
  );

  sectionChildren.push(
    new Table({
      rows: [headerRow, ...itemRows],
      columnWidths,
      width: { size: columnWidths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      visuallyRightToLeft: true,
    }),
  );

  sectionChildren.push(
    rtlParagraph({
      children: [new TextRun({ text: '' })],
      spacing: { after: 100 },
    }),
  );

  const summaryItems: Array<[string, string]> = [['جمع کل', formatCurrency(totals.subtotal)]];
  if (totals.discountAmount > 0) {
    summaryItems.push(['تخفیف', `-${formatCurrency(totals.discountAmount)}`]);
  }
  if (totals.taxAmount > 0) {
    summaryItems.push(['مالیات', formatCurrency(totals.taxAmount)]);
  }
  summaryItems.push([totalLabel(draft.documentType), formatCurrency(totals.grandTotal)]);

  for (const [label, value] of summaryItems) {
    const isGrand = label === totalLabel(draft.documentType);
    sectionChildren.push(
      rtlParagraph({
        children: [
          new TextRun({ text: `${label}: `, bold: isGrand, size: isGrand ? 24 : 20 }),
          ...wordTextRuns(value, { bold: isGrand, size: isGrand ? 24 : 20 }),
        ],
        alignment: AlignmentType.START,
        spacing: { after: 80 },
      }),
    );
  }

  for (const { label, value } of additionalDetails(draft)) {
    sectionChildren.push(
      rtlParagraph({
        children: wordTextRuns(`${label}: ${value}`, { size: 20 }),
        spacing: { after: 80 },
      }),
    );
  }
  if (draft.notes) {
    sectionChildren.push(
      rtlParagraph({
        children: [new TextRun({ text: 'توضیحات', bold: true, size: 22 })],
        spacing: { before: 200, after: 100 },
      }),
    );
    sectionChildren.push(
      rtlParagraph({
        children: wordTextRuns(draft.notes, { size: 20 }),
        spacing: { after: 100 },
      }),
    );
  }

  if (draft.footer) {
    sectionChildren.push(
      rtlParagraph({
        children: wordTextRuns(draft.footer, { size: 18 }),
        spacing: { before: 160 },
      }),
    );
  }
  sectionChildren.push(
    rtlParagraph({
      children: [new TextRun({ text: DISCLAIMER, size: 16, color: '666666', italics: true })],
      spacing: { before: 400, after: 200 },
    }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: convertInchesToTwip(1),
              bottom: convertInchesToTwip(1),
              left: convertInchesToTwip(1.25),
              right: convertInchesToTwip(1.25),
            },
          },
        },
        children: sectionChildren,
      },
    ],
    styles: {
      default: {
        document: {
          run: { font: 'Arial', size: 20 },
          paragraph: { alignment: AlignmentType.START },
        },
      },
    },
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.docx') ? filename : `${filename}.docx`;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function isDocxAvailable(): boolean {
  return true;
}
