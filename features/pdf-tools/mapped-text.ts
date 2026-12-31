import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

type Item = TextItem | TextMarkedContent;

// The pinned worker optionally includes a short run in its original glyph order.
// Its normal logical string remains authoritative for every visible character.
function hint(item: TextItem) {
  return 'mappedVisual' in item &&
    typeof item.mappedVisual === 'string' &&
    item.mappedVisual.length <= 272
    ? item.mappedVisual
    : undefined;
}

export function pdfTextItemCost(item: Item) {
  return 'str' in item ? Math.max(item.str.length, hint(item)?.length ?? 0) + 1 : 1;
}

const letters = /^[\u0621-\u063a\u0641-\u064aپچژکگیۀ]+$/u;
function restoreJoins(item: TextItem, visual: string) {
  if (!visual.includes('\u200c')) {
    return item;
  }
  const logical = [...visual].reverse().join('');
  if (
    logical.replaceAll('\u200c', '') !== item.str ||
    !logical.split(/[ \u200c]/u).every((word) => letters.test(word))
  ) {
    return item;
  }
  return { ...item, str: logical };
}

function mixedOrder(item: TextItem, visual: string) {
  // A short RTL label can fall below PDF.js's RTL threshold beside a long
  // Latin identifier. Confirm the visual glyphs, never reverse the identifier.
  const words = item.str.split(' ');
  if (words.length !== 2) {
    return;
  }
  const rtl = words.findIndex((w) => letters.test(w));
  if (rtl < 0) {
    return;
  }
  const label = words[rtl];
  const value = words[1 - rtl];
  if (!label || !value) {
    return;
  }
  if (!/^[a-z0-9._+@-]+$/i.test(value) || !/[a-z]/i.test(value)) {
    return;
  }
  const reversed = [...label].reverse().join('');
  const expected = rtl === 0 ? `${reversed} ${value}` : `${value} ${reversed}`;
  return visual === expected ? words.reverse().join(' ') : undefined;
}

function horizontal(item: TextItem) {
  const [a, b, c, d, x, y] = item.transform;
  return (
    a > 0 &&
    a === d &&
    b === 0 &&
    c === 0 &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(item.width) &&
    item.width > 0 &&
    item.height > 0
  );
}

function restorePage(items: TextItem[], send: (item: Item) => void) {
  const lines = items.filter((item) => item.str.trim());
  const hasLatinParagraph = lines.some(
    (item) => item.dir === 'ltr' && /[a-z]/i.test(item.str) && !mixedOrder(item, hint(item) ?? ''),
  );
  const alone = (line: TextItem) =>
    !lines.some(
      (other) =>
        other !== line && Math.abs(other.transform[5] - line.transform[5]) < line.height * 0.3,
    );
  const anchors = lines.filter(
    (line) =>
      line.dir === 'rtl' && /[\u0621-\u064a]{2}/u.test(line.str) && horizontal(line) && alone(line),
  );
  for (const item of items) {
    const visual = hint(item);
    if (!visual || !horizontal(item)) {
      send(item);
    } else if (item.dir === 'rtl') {
      send(restoreJoins(item, visual));
    } else {
      const text = item.dir === 'ltr' && !hasLatinParagraph && mixedOrder(item, visual);
      const right = item.transform[4] + item.width;
      const aligned =
        text &&
        alone(item) &&
        anchors.filter(
          (other) =>
            other.fontName === item.fontName &&
            other.height === item.height &&
            Math.abs(other.transform[4] + other.width - right) < 0.25,
        ).length >= 2;
      send(text && aligned ? { ...item, str: text } : item);
    }
  }
}

// Inspect a bounded, unmarked page only. Stream longer, marked or complex
// input through the normal collector without changing the original items.
export function withMappedText(send: (item: Item) => void, finish: () => void) {
  let page: TextItem[] | null = [];
  let length = 0;
  return {
    push(item: Item) {
      if (page) {
        length += pdfTextItemCost(item);
        if ('str' in item && page.length < 128 && length <= 8192) {
          page.push(item);
          return;
        }
        page.forEach(send);
        page = null;
      }
      send(item);
    },
    endLine() {
      if (page) {
        if (page.some(hint)) {
          restorePage(page, send);
        } else {
          page.forEach(send);
        }
      }
      page = [];
      length = 0;
      finish();
    },
  };
}
