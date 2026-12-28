import { afterEach, describe, expect, it, vi } from 'vitest';
import { calculateTotals, formatCurrency } from '@/lib/business-documents/calculations';
import type { BusinessDocumentDraft } from '@/lib/business-documents/types';
import { isDocument } from '@/lib/business-documents/draft-storage';
import { renderDocument } from '@/lib/business-documents/render';
import { createBusinessPdfBytes } from '@/lib/business-documents/pdf';
import { downloadDocx } from '@/lib/business-documents/export';

const line = (quantity: number, unitPrice: number, id = '1') => ({
  id,
  description: 'خدمات نمونه',
  quantity,
  unitPrice,
});

function sample(fields: Partial<BusinessDocumentDraft> = {}): BusinessDocumentDraft {
  return {
    id: 'example',
    templateId: 'invoice',
    documentType: 'invoice',
    documentNumber: 'QA-INV-001',
    documentDate: '2026-03-21',
    createdAt: '2026-03-21',
    updatedAt: '2026-03-21',
    seller: { name: 'فروشنده نمونه', economicCode: 'abc', registrationNo: 'QA-000' },
    buyer: { name: 'خریدار نمونه' },
    items: [line(1.5, 33333), line(1.5, 33333, '2')],
    ...fields,
  };
}

function output(draft: BusinessDocumentDraft) {
  const totals = calculateTotals(draft.items, draft.discountPercent, draft.taxPercent);
  return new DOMParser().parseFromString(renderDocument(draft, totals), 'text/html');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('business amounts and identifiers in the actual document', () => {
  it('uses the exact fractional toman amount for each row and preserves the sum', () => {
    const doc = output(sample());
    const rows = [...doc.querySelectorAll('.items-table tbody tr')];
    expect(rows.map((r) => r.lastElementChild?.textContent?.trim())).toEqual([
      '۴۹,۹۹۹٫۵ تومان',
      '۴۹,۹۹۹٫۵ تومان',
    ]);
    expect(doc.querySelector('.grand-total td:last-child')?.textContent).toBe('۹۹,۹۹۹ تومان');
    expect(doc.body.textContent).not.toContain('۵۰,۰۰۰ تومان');
  });

  it('keeps decimal arithmetic out of binary floating point display artifacts', () => {
    const draft = sample({
      items: [line(0.1, 0.2), line(0.7, 0.1, '2')],
      discountPercent: 10,
      taxPercent: 9,
    });
    const totals = calculateTotals(draft.items, 10, 9);
    expect(totals).toMatchObject({
      subtotal: 0.09,
      discountAmount: 0.009,
      taxAmount: 0.00729,
      grandTotal: 0.08829,
    });
    const text = output(draft).body.textContent;
    for (const n of ['۰٫۰۲', '۰٫۰۷', '۰٫۰۹', '۰٫۰۰۹', '۰٫۰۰۷۲۹', '۰٫۰۸۸۲۹'])
      expect(text).toContain(`${n} تومان`);
    expect(formatCurrency(0.0000001)).toBe('۰٫۰۰۰۰۰۰۱ تومان');
    expect(formatCurrency(Infinity)).toBe('مبلغ نامعتبر');
  });

  it('does not silently round a fractional line close to the maximum safe integer', () => {
    const doc = output(sample({ items: [line(1.5, 6000000000000001)] }));
    expect(doc.querySelector('.grand-total')?.textContent).toContain(
      '۹,۰۰۰,۰۰۰,۰۰۰,۰۰۰,۰۰۱٫۵ تومان',
    );
  });

  it('aligns a four-row proforma and taxes only the discounted amount', () => {
    const doc = output(
      sample({
        documentType: 'proforma',
        items: [line(2.5, 10000)],
        discountPercent: 7,
        taxPercent: 3,
      }),
    );
    const rows = [...doc.querySelectorAll<HTMLTableRowElement>('.totals-box tr')];
    expect(rows.map((row) => [...row.cells].map((cell) => cell.colSpan))).toEqual([
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 1],
    ]);
    expect(rows.map((row) => row.cells[1]?.textContent?.trim())).toEqual([
      '۲۵,۰۰۰ تومان',
      '-۱,۷۵۰ تومان',
      '۶۹۷٫۵ تومان',
      '۲۳,۹۴۷٫۵ تومان',
    ]);
  });

  it('preserves audited invoice, fractional proforma and positive receipt calculations', () => {
    const draft = sample({
      items: [line(2.5, 120000), line(3, 50000, '2')],
      discountPercent: 10,
      taxPercent: 9,
    });
    expect(calculateTotals(draft.items, 10, 9)).toMatchObject({
      subtotal: 450000,
      discountAmount: 45000,
      taxAmount: 36450,
      grandTotal: 441450,
    });
    expect(output(draft).querySelector('.grand-total')?.textContent).toContain('۴۴۱,۴۵۰ تومان');
    const offer = sample({
      documentType: 'proforma',
      items: [line(1.25, 33333)],
      discountPercent: 3.5,
      taxPercent: 9.5,
    });
    const original = calculateTotals(offer.items, 3.5, 9.5);
    expect(Math.round(original.grandTotal)).toBe(44028);
    expect(output(offer).querySelector('.grand-total')?.textContent).toContain(
      '۴۴,۰۲۷٫۶۸۴۷۱۸۷۵ تومان',
    );
    const receipt = sample({
      documentType: 'receipt',
      items: [line(1, 750000)],
      trackingNumber: '000QA-0123',
    });
    expect(output(receipt).querySelector('.grand-total')?.textContent).toContain('۷۵۰,۰۰۰ تومان');
    expect(output(receipt).body.textContent).toContain('000QA-0123');
  });

  it('retains the original ID, reference and leading zeroes, including in the title', () => {
    const invoice = output(sample());
    expect(invoice.title).toContain('QA-INV-001');
    expect(invoice.querySelector('.meta')?.textContent).toContain('QA-INV-001');
    const receipt = output(
      sample({
        documentType: 'receipt',
        documentNumber: 'R-۰۰1',
        invoiceReference: 'QA-INV-001',
        trackingNumber: '000019A',
      }),
    );
    for (const id of ['R-۰۰1', 'QA-INV-001', '000019A'])
      expect(receipt.body.textContent).toContain(id);
    expect(receipt.body.textContent).not.toContain('QA-INV-۰۰۱');
  });

  it('labels both optional business identifiers as self-reported and leaves their characters untouched', () => {
    const party = output(sample()).querySelector('.party-box')?.textContent ?? '';
    expect(party.match(/بدون استعلام/g)).toHaveLength(2);
    expect(party).toContain('QA-000');
    expect(party).toContain('abc');
    const corrupt = sample({
      seller: { name: 'نمونه', registrationNo: '<b>000</b>', economicCode: '<i>abc</i>' },
    });
    expect(output(corrupt).querySelector('.party-box b, .party-box i')).toBeNull();
  });

  it.each([0, 9, 100])(
    'refuses a fully discounted receipt before file creation with %i percent tax',
    async (taxPercent) => {
      const draft = sample({ documentType: 'receipt', discountPercent: 100, taxPercent });
      const totals = calculateTotals(draft.items, 100, taxPercent);
      expect(totals.grandTotal).toBe(0);
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const reason = /رسید.*(?:صفر|مثبت)/;
      expect(() => renderDocument(draft, totals)).toThrow(reason);
      await expect(createBusinessPdfBytes(draft, totals)).rejects.toThrow(reason);
      await expect(downloadDocx(draft, totals, 'synthetic.docx')).rejects.toThrow(reason);
      expect(fetch).not.toHaveBeenCalled();
      expect(click).not.toHaveBeenCalled();
      for (const documentType of ['invoice', 'proforma'] as const) {
        expect(
          output({ ...draft, documentType }).querySelector('.grand-total td:last-child')
            ?.textContent,
        ).toBe('۰ تومان');
      }
    },
  );

  it.each([
    [line(-1, 500), 0, 0],
    [line(0, 100), 0, 0],
    [line(1, -1), 0, 0],
    [line(1, 0), 0, 0],
    [line(1, 100), -1, 0],
    [line(1, 100), 100.01, 0],
    [line(1, 100), 0, 101],
    [line(1, 100), Number.NaN, 0],
    [line(1, Number.MAX_SAFE_INTEGER), 0, 0.01],
  ] as const)(
    'rejects unusable amounts even when exporting a restored draft (%j / %s / %s)',
    (item, discountPercent, taxPercent) => {
      const draft = sample({ documentType: 'receipt', items: [item], discountPercent, taxPercent });
      expect(() => output(draft)).toThrow();
    },
  );

  it('checks the exact subtotal against safe bounds before converting to a number', () => {
    const draft = sample({ items: [line(1, Number.MAX_SAFE_INTEGER), line(1, 0.1, '2')] });
    expect(() => output(draft)).toThrow();
  });

  it('keeps entered decimals through a saved draft, including a half toman beyond double precision', () => {
    const draft = sample({
      items: [{ ...line(1, 1), quantity: '١٫٥', unitPrice: '۶٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۱' }],
      taxPercent: '۰',
      discountPercent: '',
    });
    const restored: unknown = JSON.parse(JSON.stringify(draft));
    if (!isDocument(restored)) throw new Error('Decimal draft was discarded');
    expect(output(restored).querySelector('.grand-total')?.textContent).toContain(
      '۹,۰۰۰,۰۰۰,۰۰۰,۰۰۰,۰۰۱٫۵ تومان',
    );
    const small = sample({
      items: [{ ...line(1, 1), quantity: '۰٫۰۱', unitPrice: '0.3' }],
      taxPercent: '۲٫۵',
      discountPercent: '١٠',
    });
    expect(output(small).querySelector('.grand-total')?.textContent).toContain('۰٫۰۰۲۷۶۷۵ تومان');
    expect(isDocument(JSON.parse(JSON.stringify(sample())))).toBe(true);
    expect(isDocument({ ...small, items: [{ ...line(1, 1), quantity: { text: '2' } }] })).toBe(
      false,
    );
  });

  it.each([
    '۱٬۲۳',
    '۲٫۳٫۴',
    '١٠.',
    '-۱',
    '۱ ۲',
    '1e2',
    'Infinity',
    '10,00,000',
    '..2',
    '0.0',
    '0x10',
    '۱٬۰۰۰٫۵تومان',
  ])('rejects malformed or nonpositive row input %s without guessing', (raw) => {
    for (const field of ['quantity', 'unitPrice'] as const) {
      const draft = sample({ items: [{ ...line(1, 1), [field]: raw }] });
      expect(() => output(draft)).toThrow();
    }
  });

  it('checks exact decimal boundaries even if conversion to a double would make them look valid', () => {
    for (const field of ['taxPercent', 'discountPercent'] as const) {
      expect(() => output(sample({ [field]: '100.0000000000000000001' }))).toThrow();
    }
    expect(() =>
      output(sample({ items: [{ ...line(1, 1), unitPrice: '9007199254740991.01' }] })),
    ).toThrow();
  });

  it('rejects a stale summary from a different draft and preserves a small positive receipt', () => {
    const draft = sample({ documentType: 'receipt', items: [line(1, 1)], discountPercent: 99.99 });
    expect(() => renderDocument(draft, calculateTotals(sample().items))).toThrow();
    expect(output(draft).querySelector('.grand-total')?.textContent).toContain('۰٫۰۰۰۱ تومان');
  });
});
