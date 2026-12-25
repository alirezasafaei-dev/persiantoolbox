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
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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

export async function downloadPdf(htmlContent: string, filename: string): Promise<void> {
  const { downloadDocumentPdf } = await import('@/lib/document-pdf/download');
  await downloadDocumentPdf(htmlContent, filename, { contract: true });
}

export async function downloadDocx(html: string, filename: string): Promise<void> {
  const { downloadContractDocx } = await import('@/lib/document-docx/contract');
  await downloadContractDocx(html, filename);
}

export function isDocxAvailable(): boolean {
  return true;
}
