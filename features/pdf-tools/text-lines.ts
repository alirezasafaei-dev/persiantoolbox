import bidiFactory from 'bidi-js';
import { withMappedText } from './mapped-text';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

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

// Font subsets can map Persian and Arabic characters to the same glyph.
// Accept only equivalent spellings, never a hidden replacement for a visible
// value. Join controls have no visible glyph and may have an empty marked span.
function mappedText(value: string, actual: string | undefined) {
  if (!actual || value.length !== 1) {
    return value;
  }
  const toLatin = (digit: string) => digit.charCodeAt(0) & 15;
  if (
    /^[۰-۹٠-٩]$/u.test(value) &&
    /^[۰-۹٠-٩]$/u.test(actual) &&
    toLatin(value) === toLatin(actual)
  ) {
    return actual;
  }
  if (value === 'ھ' && actual === 'ه') {
    return actual;
  }
  return value;
}

const rtlScript = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}]/u;
function firstStrongIsRtl(text: string) {
  const letter = /\p{Letter}/u.exec(text)?.[0];
  return letter ? rtlScript.test(letter) : false;
}

const bidi = bidiFactory();

// PDF.js already returns logical strings inside each item. Represent each item
// by just one directional character so bidi reordering cannot reverse its
// letters, split ligatures or change the digits of a number.
function directionToken(value: string) {
  const strong = /[\p{Letter}\p{Decimal_Number}]/u.exec(value)?.[0];
  if (strong) {
    if (/\p{Decimal_Number}/u.test(strong)) {
      return '1';
    }
    return rtlScript.test(strong) ? 'ش' : 'A';
  }
  if (/^[\u066b\u066c./,:+-]+$/u.test(value)) {
    return ',';
  }
  return /^\s+$/u.test(value) ? ' ' : '.';
}

function visualText(chunks: string[]) {
  const tokens = chunks.map(directionToken).join('');
  const order = bidi.getReorderedIndices(tokens, bidi.getEmbeddingLevels(tokens, 'rtl'));
  return order
    .map((index) => chunks[index])
    .join('')
    .trim();
}

function advance(from: Position, to: Position) {
  return (to.x - from.x) * from.ux + (to.y - from.y) * from.uy;
}

export function createPdfTextLines(emit: (line: PdfTextLine) => void) {
  let chunks: string[] = [];
  let previous: Position | undefined;
  let actual: string | undefined;
  let first: Position | undefined;
  let previousRtl: Position | undefined;
  let rtlAdvances = false;
  let rtlRetreats = false;

  function endLine() {
    // Some PDF producers draw Persian in logical order (decreasing
    // coordinates). Chromium often draws the same glyphs in visual order.
    // Only reorder when multiple RTL items advance on the text baseline.
    const visual = rtlAdvances && !rtlRetreats;
    let text = visual ? visualText(chunks) : chunks.join('').trim();
    // PDF.js can emit a number before its RTL label when a PDF stores the
    // separate blocks in visual order. A colon-terminated RTL label and
    // left-to-right block positions distinguish this from a logical prefix.
    const visualLabel = /^([+−-]?[\p{Decimal_Number}\u066b\u066c.,/+-]+)\s+(.+[:：])$/u.exec(text);
    if (
      !visual &&
      visualLabel?.[1] &&
      visualLabel[2] &&
      first &&
      previous &&
      advance(first, previous) > 0 &&
      firstStrongIsRtl(visualLabel[2])
    ) {
      text = `${visualLabel[2]} ${visualLabel[1]}`;
    }
    chunks = [];
    first = undefined;
    previousRtl = undefined;
    rtlAdvances = false;
    rtlRetreats = false;
    previous = undefined;
    if (text) {
      emit({ text, rtl: firstStrongIsRtl(text) });
    }
  }

  function push(item: TextItem | TextMarkedContent) {
    if (!('str' in item)) {
      if (
        item.type === 'endMarkedContent' &&
        (actual === '\u200c' || actual === '\u200d') &&
        previous
      ) {
        chunks.push(actual);
      }
      actual =
        item.type === 'beginMarkedContentProps' &&
        'actualText' in item &&
        typeof item.actualText === 'string' &&
        item.actualText.length === 1
          ? item.actualText
          : undefined;
      return;
    }
    if (!item.str) {
      if (item.hasEOL) {
        endLine();
      }
      return;
    }
    const value = mappedText(normalText(item.str), actual);
    if (/\S/u.test(value)) {
      actual = undefined;
    }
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
      if (firstStrongIsRtl(value)) {
        if (previousRtl) {
          const delta = advance(previousRtl, current);
          rtlAdvances ||= delta > 0.1;
          rtlRetreats ||= delta < -0.1;
        }
        previousRtl = current;
      }
      first ??= current;
      previous = current;
    }
    if (item.hasEOL) {
      endLine();
    }
  }

  return withMappedText(push, endLine);
}
