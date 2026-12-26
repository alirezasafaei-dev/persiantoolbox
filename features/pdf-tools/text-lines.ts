import type { TextItem } from 'pdfjs-dist/types/src/display/api';

export type PdfTextLine = { text: string; rtl: boolean };
type Position = { x: number; y: number; ux: number; uy: number; em: number; width: number };

function position(item: TextItem): Position {
  const [a = 1, b = 0, c = 0, d = 0, x = 0, y = 0] = item.transform;
  const along = Math.hypot(a, b) || 1;
  return {
    x,
    y,
    ux: a / along,
    uy: b / along,
    em: Math.hypot(c, d) || Math.abs(item.height) || along,
    width: Math.abs(item.width),
  };
}

function normalText(value: string) {
  // Undo the presentation glyph forms emitted by some embedded Persian fonts.
  // Leave numeric separators, digits, joins and non-Arabic text as supplied.
  return value.replace(/[\uFB50-\uFDFF\uFE70-\uFEFC]/gu, (glyph) => glyph.normalize('NFKC'));
}

const rtlScript = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}]/u;
function firstStrongIsRtl(text: string) {
  const letter = /\p{Letter}/u.exec(text)?.[0];
  return letter ? rtlScript.test(letter) : false;
}

export function createPdfTextLines(emit: (line: PdfTextLine) => void) {
  let chunks: string[] = [];
  let previous: Position | undefined;
  let first: Position | undefined;

  function endLine() {
    let text = chunks.join('').trim();
    // PDF.js can emit a number before its RTL label when a PDF stores the
    // separate blocks in visual order. A colon-terminated RTL label and
    // left-to-right block positions distinguish this from a logical prefix.
    const visualLabel = /^([+−-]?[\p{Decimal_Number}\u066b\u066c.,/+-]+)\s+(.+[:：])$/u.exec(text);
    if (
      visualLabel?.[1] &&
      visualLabel[2] &&
      first &&
      previous &&
      (previous.x - first.x) * first.ux + (previous.y - first.y) * first.uy > 0 &&
      firstStrongIsRtl(visualLabel[2])
    ) {
      text = `${visualLabel[2]} ${visualLabel[1]}`;
    }
    chunks = [];
    first = undefined;
    previous = undefined;
    if (text) {
      emit({ text, rtl: firstStrongIsRtl(text) });
    }
  }

  function push(item: TextItem) {
    if (!item.str) {
      if (item.hasEOL) {
        endLine();
      }
      return;
    }
    const value = normalText(item.str);
    const current = position(item);
    const last = previous;
    if (last && /\S/u.test(value)) {
      const dx = current.x - last.x;
      const dy = current.y - last.y;
      const across = Math.abs(dx * last.uy - dy * last.ux);
      const angle = current.ux * last.ux + current.uy * last.uy;
      const em = Math.min(last.em, current.em);
      if (angle < 0.94 || across > Math.max(1.5, em * 0.3)) {
        endLine();
      } else {
        const along = dx * last.ux + dy * last.uy;
        // PDF.js can return RTL items in logical order with decreasing x.
        // Measure the blank interval rather than assuming either direction.
        const gap = Math.max(along - last.width, -along - current.width);
        const tail = chunks.at(-1) ?? '';
        if (gap > Math.max(0.7, em * 0.17) && !/\s$/u.test(tail) && !/^\s/u.test(value)) {
          chunks.push(' ');
        }
      }
    }
    chunks.push(value);
    if (/\S/u.test(value)) {
      first ??= current;
      previous = current;
    }
    if (item.hasEOL) {
      endLine();
    }
  }

  return { push, endLine };
}
