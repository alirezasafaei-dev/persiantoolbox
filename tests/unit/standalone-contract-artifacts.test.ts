import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { createDocumentPdf } from '@/lib/document-pdf/download';
import { renderLease } from '@/lib/contract-lease/render';
import { renderSaleAgreement } from '@/lib/contract-sale/render';
import { renderSalonContract } from '@/lib/contract-salon/render';
import { renderVehicleContract } from '@/lib/contract-vehicle/render';
import { leaseSample, saleSample, salonSample, vehicleSample } from '../fixtures/contract-samples';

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

const documents = [
  ['lease', () => renderLease(leaseSample, { watermark: false })],
  ['sale', () => renderSaleAgreement(saleSample, { watermark: false })],
  ['salon', () => renderSalonContract(salonSample, { watermark: false })],
  ['vehicle', () => renderVehicleContract(vehicleSample, { watermark: false })],
] as const;

for (const [name, render] of documents) {
  it(`renders a real clean standalone ${name} PDF using the production font`, async () => {
    const output = await createDocumentPdf(render(), { contract: true });
    expect((await PDFDocument.load(output)).getPageCount()).toBeGreaterThan(0);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await getDocument({ data: Uint8Array.from(output), useSystemFonts: false }).promise;
    try {
      const content: string[] = [];
      for (let page = 1; page <= pdf.numPages; page++) {
        const items = (await (await pdf.getPage(page)).getTextContent()).items;
        content.push(...items.flatMap((item) => ('str' in item ? [item.str] : [])));
      }
      const text = content.join(' ');
      expect(text).toContain('PT-SAMPLE-2468');
      expect(text.replace(/\s/gu, '')).toContain(
        '\u0660\u0669\u0660\u0660\u0660\u0660\u0660\u0660\u0660\u0660\u0660',
      );
      if (name === 'sale') {
        expect(text.replace(/\s/gu, '')).toContain(
          '\u0661\u066c\u0662\u0665\u0660\u066c\u0660\u0660\u0660\u066c\u0660\u0660\u0660\u066c\u0660\u0660\u0660',
        );
      }
    } finally {
      await pdf.destroy();
    }
  });
}
