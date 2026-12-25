import type { ResumeDraft } from './types';
import { renderDocument } from './render';

export function exportAsHtml(htmlContent: string, filename: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  try {
    a.href = url;
    a.download = filename.endsWith('.html') ? filename : `${filename}.html`;
    document.body.appendChild(a);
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
    setTimeout(() => printWindow.print(), 300);
  }
}

export async function downloadPdf(
  htmlContent: string,
  filename: string,
  rtl: boolean,
): Promise<void> {
  const { downloadDocumentPdf } = await import('@/lib/document-pdf/download');
  await downloadDocumentPdf(htmlContent, filename, { career: { rtl } });
}

export async function downloadDocx(draft: ResumeDraft, filename: string): Promise<void> {
  const { downloadContractDocx } = await import('@/lib/document-docx/contract');
  const rtl = draft.documentType !== 'resume-en';
  const html = renderDocument(draft, { watermark: false, rtl });
  await downloadContractDocx(html, filename, { career: { rtl } });
}

export function isDocxAvailable(): boolean {
  return true;
}
