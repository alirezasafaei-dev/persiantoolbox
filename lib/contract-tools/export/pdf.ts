import { contractTextToHtml } from './html';
import { createDocumentPdf } from '@/lib/document-pdf/download';

export interface PdfOptions {
  includeWatermark: boolean;
  accentColor?: { r: number; g: number; b: number };
}

// Keep the existing export interface, but use the same local Persian/RTL
// renderer as the live paid and draft document paths. Never silently skip text.
export async function generatePdf(renderedText: string, options: PdfOptions): Promise<Uint8Array> {
  return createDocumentPdf(contractTextToHtml(renderedText, options.includeWatermark), {
    contract: true,
  });
}
