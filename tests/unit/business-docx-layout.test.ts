import { afterEach, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import type * as Docx from 'docx';
import type { BusinessDocumentDraft } from '@/lib/business-documents/types';

const captured = vi.hoisted(() => ({ archive: Buffer.alloc(0) }));
vi.mock('docx', async (importOriginal) => {
  const actual = await importOriginal<typeof Docx>();
  return {
    ...actual,
    Packer: {
      toBlob: async (doc: InstanceType<typeof actual.Document>) => {
        captured.archive = await actual.Packer.toBuffer(doc);
        return new Blob([new Uint8Array(captured.archive)]);
      },
    },
  };
});
import { downloadDocx } from '@/lib/business-documents/export';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('serializes RTL defaults and matching header/body widths in the Word archive', async () => {
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const draft: BusinessDocumentDraft = {
    id: 'test',
    documentType: 'invoice',
    createdAt: '2026-11-12',
    updatedAt: '2026-11-12',
    documentDate: '2026-11-12',
    templateId: 'invoice',
    seller: { name: 'فروشنده آزمایشی' },
    buyer: { name: 'خریدار آزمایشی' },
    items: [{ id: 'i', description: 'آزمون React 19', quantity: 1, unitPrice: 100000 }],
    notes: 'صرفاً آزمون فنی؛ سند فروش واقعی نیست.',
  };
  await downloadDocx(
    draft,
    { subtotal: 100000, discountAmount: 0, taxAmount: 0, grandTotal: 100000 },
    'test.docx',
  );
  const zip = await JSZip.loadAsync(captured.archive);
  const documentXml = zip.file('word/document.xml');
  const stylesXml = zip.file('word/styles.xml');
  if (!documentXml || !stylesXml) throw new Error('Missing Word XML parts');
  const xml = new DOMParser().parseFromString(await documentXml.async('string'), 'application/xml');
  const styles = new DOMParser().parseFromString(
    await stylesXml.async('string'),
    'application/xml',
  );
  for (const paragraph of xml.querySelectorAll('p')) {
    expect(paragraph.querySelector('pPr bidi')).not.toBeNull();
  }
  expect(styles.querySelector('pPrDefault jc')?.getAttribute('w:val')).toBe('start');
  expect(xml.querySelector('tblPr bidiVisual')).not.toBeNull();
  expect(xml.querySelector('tblLayout')?.getAttribute('w:type')).toBe('fixed');
  const widths = [600, 2400, 800, 700, 1550, 1550].map(String);
  expect(Array.from(xml.querySelectorAll('gridCol'), (cell) => cell.getAttribute('w:w'))).toEqual(
    widths,
  );
  for (const row of xml.querySelectorAll('tr')) {
    expect(Array.from(row.querySelectorAll('tcW'), (cell) => cell.getAttribute('w:w'))).toEqual(
      widths,
    );
  }
  expect(xml.documentElement.textContent).toContain('آزمون React 19');
  const latinRun = Array.from(xml.querySelectorAll('r')).find(
    (run) => run.querySelector('t')?.textContent === 'React 19',
  );
  expect(latinRun?.querySelector('rtl')?.getAttribute('w:val')).toBe('false');
});

it('keeps exact amounts and unverified identifiers in the generated Word file', async () => {
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const draft: BusinessDocumentDraft = {
    id: 'test',
    documentType: 'receipt',
    documentNumber: 'R-0001',
    trackingNumber: '000019A',
    invoiceReference: 'QA-INV-001',
    createdAt: '2026-03-21',
    updatedAt: '2026-03-21',
    documentDate: '2026-03-21',
    templateId: 'receipt',
    seller: { name: 'دریافت‌کننده نمونه', registrationNo: 'QA-000', economicCode: 'abc' },
    buyer: { name: 'پرداخت‌کننده نمونه' },
    items: ['a', 'b'].map((id) => ({
      id,
      description: 'خدمات نمونه',
      quantity: 1.5,
      unitPrice: 33333,
    })),
  };
  await downloadDocx(
    draft,
    { subtotal: 99999, discountAmount: 0, taxAmount: 0, grandTotal: 99999 },
    'receipt.docx',
  );
  const xml = (await JSZip.loadAsync(captured.archive)).file('word/document.xml');
  if (!xml) throw new Error('Missing receipt XML');
  const doc = new DOMParser().parseFromString(await xml.async('string'), 'application/xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  const values = Array.from(
    doc.querySelectorAll('tr'),
    (row) => row.querySelector('tc:last-of-type')?.textContent,
  );
  expect(values.slice(1)).toEqual(['۴۹,۹۹۹٫۵ تومان', '۴۹,۹۹۹٫۵ تومان']);
  const text = doc.documentElement.textContent ?? '';
  expect(text.match(/بدون استعلام/g)).toHaveLength(2);
  for (const s of [
    'مبلغ دریافت‌شده: ۹۹,۹۹۹ تومان',
    'R-0001',
    '000019A',
    'QA-INV-001',
    'QA-000',
    'abc',
  ])
    expect(text).toContain(s);
});
