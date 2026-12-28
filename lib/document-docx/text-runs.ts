import { TextRun, type IRunOptions } from 'docx';

// w:bidi sets the paragraph direction. Applying w:rtl to an entire field also
// reverses date components and punctuation in Word. Keep the source characters
// in logical order and keep the spaces within a phone number or Latin phrase LTR as well.
const inlineLtr =
  /(https?:\/\/[\x21-\x7e]+|\([0-9۰-۹٠-٩]+\)(?:-[0-9۰-۹٠-٩]+)*|[+−-]?[a-zA-Z0-9۰-۹٠-٩]+(?:[./:@_+٫٬,%-][a-zA-Z0-9۰-۹٠-٩]+)*)/g;

export function wordTextRuns(text: string, style: IRunOptions, rtl = true): TextRun[] {
  if (!rtl || !text) {
    return [new TextRun({ ...style, text, rightToLeft: rtl })];
  }
  const parts = text.split(inlineLtr);
  const runs: TextRun[] = [];
  for (let index = 0; index < parts.length; index++) {
    let part = parts[index];
    if (!part) {
      continue;
    }
    const ltr = index % 2 === 1;
    // Word otherwise treats each space as an RTL run, reversing the groups.
    while (ltr && /^[ \t]+$/.test(parts[index + 1] ?? '') && parts[index + 2]) {
      part += (parts[index + 1] ?? '') + parts[index + 2];
      index += 2;
    }
    runs.push(new TextRun({ ...style, text: part, rightToLeft: !ltr }));
  }
  return runs;
}
