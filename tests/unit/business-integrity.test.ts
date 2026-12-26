import { additionalDetails, validateDocumentSettings } from '@/lib/business-documents/details';
import { describe, it, expect } from 'vitest';
import { calculateTotals, generateDocumentNumber } from '@/lib/business-documents/calculations';
import { renderDocument } from '@/lib/business-documents/render';
import {
  validateItems,
  validateParty,
  type BusinessDocumentDraft,
} from '@/lib/business-documents/types';

function sample(): BusinessDocumentDraft {
  return {
    id: 'fixture',
    documentType: 'receipt',
    templateId: 'receipt',
    documentNumber: 'QA-281',
    documentDate: '2026-03-21',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    seller: { name: 'نمونه دریافت‌کننده' },
    buyer: { name: 'پرداخت‌کننده نمونه' },
    items: [{ id: 'test', description: 'خدمات نمونه', quantity: 1, unitPrice: 750000 }],
  };
}

describe('business document integrity', () => {
  it('distinguishes a valid identifier from a repeated or bad check digit in every digit set', () => {
    for (const id of ['0000000000', '۱۱۱۱۱۱۱۱۱۱', '١٢٣٤٥٦٧٨٩٠', '0012345670']) {
      expect(validateParty({ name: 'نمونه', nationalId: id }, 'فروشنده')).not.toEqual([]);
    }
    for (const id of ['0012345679', '۰۰۱۲۳۴۵۶۷۹', '٠٠١٢٣٤٥٦٧٩']) {
      expect(
        validateParty({ name: 'نمونه', nationalId: id, phone: '۰۹۰۰۰۰۰۰۰۰۰' }, 'فروشنده'),
      ).toEqual([]);
    }
  });
  it('rejects invalid numbers and unsafe line products', () => {
    for (const n of [NaN, Infinity, -2, 0, Number.MAX_SAFE_INTEGER]) {
      expect(
        validateItems([{ id: 'q', description: 'شرح', quantity: n, unitPrice: 10 }]),
      ).not.toEqual([]);
      expect(
        validateItems([{ id: 'p', description: 'شرح', unitPrice: n, quantity: 10 }]),
      ).not.toEqual([]);
    }
  });
  it('prints receipt semantics and treats all identifiers as text', () => {
    const draft = sample();
    draft.documentNumber = 'QA <b>سند</b>';
    draft.seller.registrationNo = '<i>ثبت</i>';
    draft.seller.economicCode = '<i>اقتصاد</i>';
    draft.buyer.phone = '<u>تلفن</u>';
    draft.buyer.nationalId = '<u>شناسه</u>';
    draft.logoDataUrl = 'https://invalid.example/logo.png';
    const html = renderDocument(draft, calculateTotals(draft.items));
    expect(html).toContain('مبلغ دریافت‌شده');
    expect(html).not.toContain('مبلغ قابل پرداخت');
    expect(html).not.toContain('<b>سند</b>');
    expect(html).not.toMatch(/<(i|u)>(ثبت|اقتصاد|تلفن|شناسه)/);
    expect(html).not.toContain('https://invalid.example');
    expect(html).toContain('۷۵۰,۰۰۰ تومان');
  });
  it('uses the existing numbering prefix even after a damaged counter', () => {
    localStorage.setItem('pt_doc_counter_receipt', 'broken');
    expect(generateDocumentNumber('receipt')).toMatch(/^REC-[۰-۹]+-[۰-۹]+$/);
  });
});

describe('reviewed document settings', () => {
  it('requires an explicit number and real date and checks proforma expiry', () => {
    const draft: BusinessDocumentDraft = {
      ...sample(),
      documentType: 'proforma',
      validUntil: '2026-03-20',
    };
    expect(validateDocumentSettings(draft)).toHaveLength(1);
    expect(validateDocumentSettings({ ...draft, validUntil: '2026-03-21' })).toEqual([]);
    expect(
      validateDocumentSettings({ ...sample(), documentNumber: '   ', documentDate: '2026-02-29' }),
    ).toHaveLength(2);
  });
  it('only exports details of the selected type and escapes their values', () => {
    const draft = {
      ...sample(),
      paymentMethod: 'پرداخت نقدی',
      trackingNumber: 'TRX-421',
      invoiceReference: 'INV-123',
      paymentTerms: '<test>فقط پیش‌فاکتور',
      deliveryTerms: 'آماده ارسال',
      validUntil: '2026-03-21',
    };
    const totals = calculateTotals(draft.items);
    const html = renderDocument(draft, totals);
    expect(html).toContain('TRX-421');
    expect(html).toContain('پرداخت نقدی');
    expect(html).not.toContain('فقط پیش‌فاکتور');
    const offer = renderDocument({ ...draft, documentType: 'proforma' }, totals);
    expect(offer).toContain('آماده ارسال');
    expect(offer).toContain('۱۴۰۵/۰۱/۰۱');
    expect(offer).toContain('&lt;test&gt;');
    expect(offer).not.toContain('TRX-421');
    expect(additionalDetails({ ...draft, documentType: 'invoice' })).toEqual([]);
  });
});
