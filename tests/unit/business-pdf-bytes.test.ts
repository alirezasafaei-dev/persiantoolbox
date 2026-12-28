import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';
import { createBusinessPdfBytes } from '@/lib/business-documents/pdf';
import type { BusinessDocumentDraft } from '@/lib/business-documents/types';
const draft: BusinessDocumentDraft = {
  id: 'synthetic',
  documentType: 'invoice',
  templateId: 'invoice',
  createdAt: '2026-11-12',
  updatedAt: '2026-11-12',
  documentDate: '2026-11-12',
  seller: { name: 'فروشنده آزمایشی', email: 'seller@example.test' },
  buyer: { name: 'خریدار آزمایشی' },
  items: [{ id: '1', description: 'آزمون React 19', quantity: 1, unitPrice: 100000 }],
  notes: 'سند آزمایشی',
  footer: 'پایان سند',
};
const totals = { subtotal: 100000, discountAmount: 0, taxAmount: 0, grandTotal: 100000 };
afterEach(() => vi.unstubAllGlobals());
it('rejects missing fonts instead of producing a false successful export', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  await expect(createBusinessPdfBytes(draft, totals)).rejects.toThrow();
});
it('creates actual PDF bytes locally and paginates long tables', async () => {
  const bytes = readFileSync('public/fonts/Vazirmatn-Regular.ttf');
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    }),
  );
  const result = await createBusinessPdfBytes(
    {
      ...draft,
      documentNumber: 'INV-TEST',
      discountPercent: 10,
      taxPercent: 9,
      seller: { ...draft.seller, address: 'نشانی آزمایشی' },
      items: Array.from({ length: 65 }, (_, i) => ({
        ...draft.items[0]!,
        id: String(i),
        quantity: 1.5,
        description: 'طراحی سایت (React 19) و پشتیبانی؛ متن طولانی برای آزمون صفحه‌بندی',
      })),
    },
    { subtotal: 9750000, taxAmount: 789750, discountAmount: 975000, grandTotal: 9564750 },
    { watermark: true },
  );
  expect(new TextDecoder().decode(result.slice(0, 5))).toBe('%PDF-');
  const pdf = await PDFDocument.load(result);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  expect(pdf.getPages().every((p) => p.getWidth() === 595 && p.getHeight() === 842)).toBe(true);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const reader = await getDocument({ data: result, useSystemFonts: false }).promise;
  try {
    const pages: string[] = [];
    for (let number = 1; number <= reader.numPages; number++) {
      const content = await (await reader.getPage(number)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
    }
    expect(pages.join(' ')).toContain('React 19');
    const totalsPage = pages.find((page) => page.includes('مبلغ قابل پرداخت'));
    expect(totalsPage).toContain('جمع کل');
    expect(totalsPage?.replace(/\s/g, '')).toContain('۹,۵۶۴,۷۵۰');
    expect(pages.join(' ')).toContain('seller@example.test');
    expect(pages.join(' ')).toContain(draft.notes);
    expect(pages.join(' ')).toContain(draft.footer);
    expect(pages.every((page) => page.includes('PersianToolbox'))).toBe(true);
  } finally {
    await reader.destroy();
  }
}, 30000);

it.each(['invoice', 'proforma', 'receipt'] as const)(
  'preserves an embedded logo for %s',
  async (documentType) => {
    const bytes = readFileSync('public/fonts/Vazirmatn-Regular.ttf');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () =>
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      }),
    );
    const logoDataUrl = `data:image/png;base64,${readFileSync('public/favicon-32.png').toString('base64')}`;
    const result = await createBusinessPdfBytes({ ...draft, documentType, logoDataUrl }, totals);
    const pdf = await PDFDocument.load(result);
    expect(pdf.getPages()[0]?.node.Resources()?.has(PDFName.of('XObject'))).toBe(true);

    const { getDocument, OPS, Util } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const reader = await getDocument({ data: result, useSystemFonts: false }).promise;
    try {
      const first = await reader.getPage(1);
      const { fnArray, argsArray } = await first.getOperatorList();
      const logo = fnArray.indexOf(OPS.paintImageXObject);
      expect(logo).toBeGreaterThan(0);
      let matrix = [1, 0, 0, 1, 0, 0];
      for (let i = 0; i < logo; i++) {
        if (fnArray[i] === OPS.transform) matrix = Util.transform(matrix, argsArray[i]);
      }
      const title = (await first.getTextContent()).items.find(
        (item) => 'str' in item && item.str.trim(),
      );
      if (!title || !('str' in title)) throw new Error('Missing document title');
      // PDF text is positioned by baseline. Keep the whole title em below the logo.
      const logoBottom = matrix[5] ?? 0;
      expect(logoBottom - title.transform[5]).toBeGreaterThanOrEqual(title.height + 4);
    } finally {
      await reader.destroy();
    }
  },
);

it('keeps exact amounts and unverified identifiers in PDF text', async () => {
  vi.stubGlobal('fetch', async (path: string) => {
    const bytes = readFileSync(`public${path}`);
    return {
      ok: true,
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  });
  const result = await createBusinessPdfBytes(
    {
      ...draft,
      documentNumber: 'QA-INV-001',
      seller: { ...draft.seller, registrationNo: 'QA-000', economicCode: 'abc' },
      items: ['a', 'b'].map((id) => ({
        id,
        description: 'خدمات نمونه',
        quantity: 1.5,
        unitPrice: 33333,
      })),
    },
    { subtotal: 99999, discountAmount: 0, taxAmount: 0, grandTotal: 99999 },
  );
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const reader = await getDocument({ data: result, useSystemFonts: false }).promise;
  try {
    expect(reader.numPages).toBe(1);
    const page = await reader.getPage(1);
    const content = await page.getTextContent();
    const text = content.items
      .flatMap((item) => ('str' in item ? [item.str] : []))
      .join('')
      .replace(/\s/g, '');
    expect(text.match(/۴۹,۹۹۹٫۵/g)).toHaveLength(2);
    expect(text.match(/۹۹,۹۹۹/g)).toHaveLength(2);
    expect(text.match(/بدوناستعلام/g)).toHaveLength(2);
    for (const id of ['QA-INV-001', 'QA-000', 'abc']) expect(text).toContain(id);
  } finally {
    await reader.destroy();
  }
}, 30000);
