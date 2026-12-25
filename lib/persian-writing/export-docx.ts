import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';

// Local text only. Maintain paragraph order (including empty lines) and RTL
// layout without executing or embedding markup from a user's text.
export async function createWritingDocx(text: string): Promise<Blob> {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const doc = new Document({
    sections: [
      {
        children: lines.map(
          (line) =>
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: line, rightToLeft: true, font: 'Arial', size: 22 })],
            }),
        ),
      },
    ],
  });
  return Packer.toBlob(doc);
}
