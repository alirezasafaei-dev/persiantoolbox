import { careerExportText, isCareerTextBlock } from '@/lib/career-documents/export-html';
import { wordTextRuns } from './text-runs';
import { AlignmentType, Document, ImageRun, Packer, Paragraph, convertInchesToTwip } from 'docx';

// Export the same inert, local HTML that the user reviewed, not a second incomplete
// projection of the form fields. No external images or document data are fetched.
type DocumentDocxOptions = { career?: { rtl: boolean } };

export async function createContractDocx(
  html: string,
  options: DocumentDocxOptions = {},
): Promise<Blob> {
  const rtl = options.career?.rtl ?? true;
  const template = document.createElement('template');
  template.innerHTML = html;
  const content = template.content.querySelector('.container');
  if (!content) {
    throw new Error('Contract content unavailable');
  }
  const children: Paragraph[] = [];
  const paragraph = (
    text: string,
    heading = false,
    title = false,
    paragraphRtl = rtl,
    group?: Element,
  ) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const bodySize = heading ? 24 : 22;
    children.push(
      new Paragraph({
        bidirectional: paragraphRtl,
        ...(group && { keepLines: true, keepNext: group.nextElementSibling !== null }),
        alignment: title ? AlignmentType.CENTER : AlignmentType.START,
        spacing: { before: heading ? 180 : 0, after: 90 },
        children: wordTextRuns(
          trimmed,
          { bold: heading, size: title ? 30 : bodySize },
          paragraphRtl,
        ),
      }),
    );
  };
  const image = async (element: HTMLImageElement) => {
    const source = element.getAttribute('src') ?? '';
    if (
      !/^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,/i.test(
        source,
      )
    ) {
      throw new Error('Unsupported signature image');
    }
    const bitmap = new Image();
    bitmap.src = source;
    await bitmap.decode();
    const scale = Math.min(1, 360 / bitmap.naturalWidth, 180 / bitmap.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Signature canvas unavailable');
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Signature conversion failed'))),
        'image/png',
      );
    });
    children.push(
      new Paragraph({
        bidirectional: rtl,
        alignment: AlignmentType.START,
        children: [
          new ImageRun({
            type: 'png',
            data: new Uint8Array(await blob.arrayBuffer()),
            transformation: { width: canvas.width, height: canvas.height },
          }),
        ],
      }),
    );
  };
  const visit = async (element: Element): Promise<void> => {
    if (element.matches('script, style, .watermark')) {
      return;
    }
    if (element instanceof HTMLImageElement) {
      await image(element);
      return;
    }
    if (options.career && isCareerTextBlock(element)) {
      const heading = element.matches('h1,h2,h3,.letter-subject');
      const title = element.matches('h1');
      for (const line of careerExportText(element).split('\n')) {
        paragraph(element.matches('li') ? `• ${line}` : line, heading, title);
      }
      return;
    }
    if (element.matches('.signature-line')) {
      paragraph('____________________________');
      paragraph(element.textContent ?? '');
      return;
    }
    const title = element.matches('h1, .title');
    const heading = title || element.matches('h2,h3,.section-title,.clause-title');
    if (element.matches('.field, .field-row, tr')) {
      paragraph(
        Array.from(element.childNodes, (node) => node.textContent?.trim())
          .filter(Boolean)
          .join(' '),
      );
      return;
    }
    if (heading || element.matches('p') || !element.children.length) {
      const grouped = element.parentElement?.matches('.clause, .contract-signatures');
      paragraph(
        element.textContent ?? '',
        heading,
        title,
        rtl && !element.closest('[dir="ltr"]'),
        grouped ? element : undefined,
      );
      return;
    }
    for (const child of element.children) {
      await visit(child);
    }
  };
  const watermark = template.content.querySelector('.watermark')?.textContent;
  if (watermark) {
    paragraph(watermark, true);
  }
  await visit(content);
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: convertInchesToTwip(0.75),
              bottom: convertInchesToTwip(0.75),
              left: convertInchesToTwip(0.85),
              right: convertInchesToTwip(0.85),
            },
          },
        },
        children,
      },
    ],
    styles: { default: { document: { run: { font: 'Arial', size: 22 } } } },
  });
  return Packer.toBlob(doc);
}

export async function downloadContractDocx(
  html: string,
  filename: string,
  options: DocumentDocxOptions = {},
): Promise<void> {
  const blob = await createContractDocx(html, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename.endsWith('.docx') ? filename : `${filename}.docx`;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
