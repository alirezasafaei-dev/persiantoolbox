import { TextRun, type IRunOptions } from 'docx';

// w:bidi sets the paragraph direction. Applying w:rtl to an entire field also
// reverses date components and punctuation in Word. Keep the source characters
// in logical order and give each number or Latin identifier its own LTR run.
const inlineLtr =
  /(https?:\/\/[\x21-\x7e]+|[+−-]?[a-zA-Z0-9۰-۹٠-٩]+(?:[./:@_+٫٬,%-][a-zA-Z0-9۰-۹٠-٩]+)*)/g;

export function wordTextRuns(text: string, style: IRunOptions, rtl = true): TextRun[] {
  if (!rtl || !text) {
    return [new TextRun({ ...style, text, rightToLeft: rtl })];
  }
  return text
    .split(inlineLtr)
    .flatMap((part, index) =>
      part ? [new TextRun({ ...style, text: part, rightToLeft: index % 2 === 0 })] : [],
    );
}
