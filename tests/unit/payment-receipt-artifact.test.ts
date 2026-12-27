import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  canDownloadPaymentReceipt,
  createPaymentReceiptPdf,
  paymentPlanTitle,
} from '@/lib/payments/receipt-pdf';
import type { PaymentEntry } from '@/components/features/monetization/account-utils';

const receipt: PaymentEntry = {
  id: '88888888-0000-4000-8000-000000000001',
  amount: 49000,
  currency: 'TOMAN',
  method: 'zarinpal',
  status: 'completed',
  planId: 'pack-3',
  createdAt: Date.UTC(2026, 1, 1),
  completedAt: Date.UTC(2026, 1, 1) + 2000,
  delivered: true,
};
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const match = url.match(/^\/fonts\/Vazirmatn-(Regular|Bold)\.ttf$/);
      if (!match) throw new Error('Unexpected request');
      return new Response(Uint8Array.from(readFileSync(`public/fonts/Vazirmatn-${match[1]}.ttf`)));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  { status: 'pending' },
  { status: 'reconciliation_required' },
  { status: 'failed' },
  { currency: 'UNKNOWN' },
  { completedAt: undefined },
  { amount: NaN },
  { amount: -1 },
  { id: '<img src=x onerror=alert(1)>' },
])('refuses an unverified or malformed receipt: %j', async (change) => {
  const { completedAt, ...rest } = { ...receipt, ...change };
  const candidate: PaymentEntry = completedAt === undefined ? rest : { ...rest, completedAt };
  expect(canDownloadPaymentReceipt(candidate)).toBe(false);
  await expect(createPaymentReceiptPdf(candidate)).rejects.toThrow('Receipt unavailable');
  expect(fetch).not.toHaveBeenCalled();
});

it.each([true, false])(
  'renders the recorded amount, exact ID and actual delivery status (%s)',
  async (delivered) => {
    const bytes = await createPaymentReceiptPdf({ ...receipt, delivered });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await getDocument({ data: Uint8Array.from(bytes), useSystemFonts: false }).promise;
    try {
      const items = (await (await pdf.getPage(1)).getTextContent()).items;
      const text = items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
      const numeric = text
        .replace(/[۰-۹٠-٩]/gu, (digit) => String(digit.codePointAt(0)! % 16))
        .replace(/\s/gu, '');
      expect(numeric).toContain(receipt.id);
      expect(numeric).toContain('49٬000');
      expect(text.replace(/\s/gu, '')).toContain(
        (delivered ? 'تحویل ثبت شده است.' : 'تحویل خرید هنوز تأیید نشده است.').replace(/\s/gu, ''),
      );
    } finally {
      await pdf.destroy();
    }
  },
);

it('renders the checkout title and retains a catalog fallback for historical receipts', async () => {
  expect(paymentPlanTitle(receipt)).toBe('بسته ۳ اعتباری');
  const snapshot = { ...receipt, planTitle: 'بسته آزمایشی' };
  const bytes = await createPaymentReceiptPdf(snapshot);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: Uint8Array.from(bytes), useSystemFonts: false }).promise;
  try {
    const { items } = await (await pdf.getPage(1)).getTextContent();
    const text = items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
    expect(text.replace(/\s/gu, '')).toContain('بستهآزمایشی');
    expect(paymentPlanTitle(snapshot)).toBe(snapshot.planTitle);
  } finally {
    await pdf.destroy();
  }
});
