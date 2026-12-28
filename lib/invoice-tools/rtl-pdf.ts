import fontkit, { type Font, type GlyphRun } from '@pdf-lib/fontkit';
import bidiFactory from 'bidi-js';
import { InvoicePdfInputError } from './export-error';
import { createCompositeInvoiceFont } from './composite-pdf-font';
import type { PDFDocument } from 'pdf-lib';
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  type PDFPage,
  beginText,
  endText,
  setFontAndSize,
  setTextMatrix,
  showText,
  setFillingRgbColor,
  type RGB,
} from 'pdf-lib';

const bidi = bidiFactory();
const graphemes = new Intl.Segmenter('fa', { granularity: 'grapheme' });
const variationSelector = (point: number) =>
  (point >= 0xfe00 && point <= 0xfe0f) || (point >= 0xe0100 && point <= 0xe01ef);
// Ignore user bidi formatting overrides. Keep joining controls, marks and ordinary Unicode.
export const invoiceText = (text: string) =>
  text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
const hexId = (id: number) => id.toString(16).padStart(4, '0');

// Grouped phones may include a country prefix, spaces, parentheses and hyphens.
// Keep plain digit strings on the existing per-character selection path.
function isGroupedPhone(value: string) {
  if (
    !/^\+?[0-9۰-۹٠-٩][0-9۰-۹٠-٩ ()-]{5,30}[0-9۰-۹٠-٩]$/u.test(value) ||
    /^[0-9۰-۹٠-٩]{4}-[0-9۰-۹٠-٩]{2}-[0-9۰-۹٠-٩]{2}$/u.test(value)
  ) {
    return false;
  }
  const digits = value.replace(/[^0-9۰-۹٠-٩]/gu, '');
  return digits.length >= 7 && digits.length <= 17 && digits !== value;
}

// In RTL paragraphs the bidi class of a hyphen can split an ISO date into
// three separate runs. Use a numeric separator only for direction resolution.
// The original glyphs and Unicode mapping remain unchanged.
function bidiInput(text: string) {
  const dates = text.replace(
    /(?<![0-9۰-۹٠-٩])[0-9۰-۹٠-٩]{4}-[0-9۰-۹٠-٩]{2}-[0-9۰-۹٠-٩]{2}(?![0-9۰-۹٠-٩])/gu,
    (date) => date.replaceAll('-', '/'),
  );
  // A phone may be an entire line, a field value or part of a contact list.
  // Resolve its separators and country prefix in one LTR run. Substitute only
  // for bidi levels, preserving both the glyphs and their original Unicode.
  return dates.replace(
    /(^|[:|][ \t]*)(\+?[0-9۰-۹٠-٩][0-9۰-۹٠-٩ ()-]{5,30}[0-9۰-۹٠-٩])(?=[ \t]*(?:\||$))/gu,
    (match, prefix: string, value: string) =>
      isGroupedPhone(value) ? prefix + 'L'.repeat(value.length) : match,
  );
}

function strongDirections(text: string) {
  let rtl = false;
  let ltr = false;
  for (const character of text) {
    const type = bidi.getBidiCharTypeName(character);
    rtl ||= type === 'R' || type === 'AL';
    ltr ||= type === 'L';
  }
  return { rtl, ltr };
}

function directionalParagraphs(text: string): string[] {
  const direction = strongDirections(text);
  if (!direction.rtl || !direction.ltr) {
    return [text];
  }
  const { levels } = bidi.getEmbeddingLevels(bidiInput(text), 'rtl');
  const runs: { text: string; rtl: boolean; latin: boolean }[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const rtl = Boolean((levels[index] ?? 1) % 2);
    let run = runs.at(-1);
    if (!run || run.rtl !== rtl) {
      run = { text: '', rtl, latin: false };
      runs.push(run);
      if (runs.length > 64) {
        throw new InvoicePdfInputError();
      }
    }
    run.text += segment;
  }
  for (const run of runs) {
    run.latin = !run.rtl && strongDirections(run.text).ltr;
  }
  for (const [index, run] of runs.entries()) {
    if (!run.latin) {
      continue;
    }
    // Keep punctuation with the following/preceding word, rather than orphaning
    // brackets when their bidi level belongs to the surrounding Persian text.
    const previous = runs[index - 1];
    const next = runs[index + 1];
    const pairs: Record<string, string> = {
      '(': ')',
      '[': ']',
      '{': '}',
      '\u00ab': '\u00bb',
      '\u2039': '\u203a',
      '<': '>',
      '\u201c': '\u201d',
      '\u2018': '\u2019',
      '"': '"',
      "'": "'",
    };
    // Symmetric quotes are moved only as a pair; apostrophes inside words stay intact.
    while (previous && next) {
      const before = previous.text.trimEnd();
      const after = next.text.trimStart();
      const opener = before.at(-1);
      if (!opener || !pairs[opener] || pairs[opener] !== after[0]) {
        break;
      }
      const opening = previous.text.slice(before.length - 1);
      const closing = next.text.slice(0, next.text.length - after.length + 1);
      previous.text = previous.text.slice(0, -opening.length);
      next.text = next.text.slice(closing.length);
      run.text = opening + run.text + closing;
    }
    const opening = previous?.text.match(/(?:\(|\[|\{|«)+[ \t]*$/u)?.[0];
    if (previous && opening) {
      previous.text = previous.text.slice(0, -opening.length);
      run.text = opening + run.text;
    }
    const closing = next?.text.match(/^[ \t]*(?:\)|\]|\}|»|[.,;:!?،؛])+/u)?.[0];
    if (next && closing) {
      next.text = next.text.slice(closing.length);
      run.text += closing;
    }
  }
  const paragraphs: string[] = [];
  let rtlText = '';
  for (const run of runs) {
    if (run.latin) {
      if (rtlText.trim()) {
        paragraphs.push(rtlText);
      }
      rtlText = '';
      paragraphs.push(run.text);
    } else {
      // Numeric-only runs stay with Persian text; they do not cause this defect.
      rtlText += run.text;
    }
  }
  if (rtlText.trim()) {
    paragraphs.push(rtlText);
  }
  return paragraphs;
}
type PositionedGlyph = {
  id: number;
  unicode: string;
  x: number;
  y: number;
  advance: number;
  width: number;
  run: number;
};
type Line = { glyphs: PositionedGlyph[]; width: number };

function shape(font: Font, input: string, onMissingGlyph?: (text: string) => void): Line {
  const text = invoiceText(input);
  if (!text) {
    return { glyphs: [], width: 0 };
  }
  const direction = strongDirections(text);
  const directional = bidiInput(text);
  const embedding = bidi.getEmbeddingLevels(
    directional,
    !direction.rtl && direction.ltr ? 'ltr' : 'rtl',
  );
  const visualOrder = bidi.getReorderedIndices(directional, embedding);
  const visualPositions = new Map(visualOrder.map((logical, visual) => [logical, visual]));
  const runs: { text: string; start: number; level: number; visual: number }[] = [];
  let index = 0;
  // Iterate code points, keeping UTF-16 offsets only for the bidi engine's indexing API.
  for (const character of text) {
    const level = embedding.levels[index] ?? 1;
    let run = runs.at(-1);
    if (!run || run.level !== level) {
      run = { text: '', start: index, level, visual: Infinity };
      runs.push(run);
    }
    run.text += character;
    run.visual = Math.min(run.visual, visualPositions.get(index) ?? index);
    index += character.length;
  }
  const glyphs: PositionedGlyph[] = [];
  let x = 0;
  for (const run of runs.sort((a, b) => a.visual - b.visual)) {
    const characters: string[] = [];
    const shapingCharacters: string[] = [];
    for (const { segment } of graphemes.segment(run.text)) {
      const points = Array.from(segment);
      const unsupported =
        variationSelector(points[0]?.codePointAt(0) ?? 0) ||
        points.some((character) => {
          const point = character.codePointAt(0) ?? 0;
          // Joining/variation controls affect the preceding grapheme without needing their own outline.
          if (point === 0x200c || point === 0x200d || variationSelector(point)) {
            return false;
          }
          return font.glyphForCodePoint(point).id === 0;
        });
      if (unsupported) {
        onMissingGlyph?.(segment);
        shapingCharacters.push('\ufffd');
        characters.push(segment);
      } else {
        for (const character of points) {
          if (variationSelector(character.codePointAt(0) ?? 0)) {
            const previous = characters.length - 1;
            characters[previous] = (characters[previous] ?? '') + character;
            continue;
          }
          shapingCharacters.push(
            run.level % 2 ? (bidi.getMirroredCharacter(character) ?? character) : character,
          );
          characters.push(character);
        }
      }
    }
    // This installed fontkit version supports direction, though its bundled TS declaration omits it.
    const layout = font.layout.bind(font) as (
      text: string,
      features: string[],
      script: undefined,
      language: undefined,
      direction: 'rtl' | 'ltr',
    ) => GlyphRun;
    const shaped = layout(
      shapingCharacters.join(''),
      [],
      undefined,
      undefined,
      run.level % 2 ? 'rtl' : 'ltr',
    );
    const logicalGlyphs = shaped.glyphs.map((glyph, i) => ({ glyph, index: i }));
    if (run.level % 2) {
      logicalGlyphs.reverse();
    }
    // Fontkit may return a cached localized numeral glyph without codePoints.
    // For a numeric run with one glyph per original character, the mapping is
    // unambiguous. Preserve the submitted code point without guessing clusters.
    const oneToOneNumber =
      logicalGlyphs.length === characters.length &&
      characters.every((character) =>
        /^[0-9\u0660-\u0669\u06f0-\u06f9\u066b\u066c.,/+:-]$/u.test(character),
      ) &&
      logicalGlyphs.every(({ glyph }) => glyph.codePoints.length <= 1);
    let cursor = 0;
    const unicode = new Map<number, string>();
    for (const entry of logicalGlyphs) {
      const length = oneToOneNumber ? 1 : entry.glyph.codePoints.length;
      const cluster = characters.slice(cursor, cursor + length);
      unicode.set(entry.index, (run.level % 2 ? cluster.reverse() : cluster).join(''));
      cursor += length;
    }
    if (cursor !== characters.length) {
      throw new Error('Unsupported invoice font cluster mapping');
    }
    for (const [i, glyph] of shaped.glyphs.entries()) {
      const position = shaped.positions[i];
      if (!position) {
        throw new Error('Missing invoice glyph position');
      }
      const glyphUnicode = unicode.get(i) ?? '';
      const visibleGlyph = glyph.id === 0 ? font.glyphForCodePoint(0xfffd) : glyph;
      if (glyph.id === 0) {
        onMissingGlyph?.(unicode.get(i) ?? '');
      }
      const advance = glyph.id === 0 ? visibleGlyph.advanceWidth : position.xAdvance;
      glyphs.push({
        id: visibleGlyph.id,
        unicode: glyphUnicode,
        x: x + position.xOffset,
        y: position.yOffset,
        advance,
        width: visibleGlyph.advanceWidth,
        run: run.start,
      });
      x += advance;
    }
  }
  return { glyphs, width: x };
}

export async function createInvoiceFont(
  doc: PDFDocument,
  bytes: Uint8Array,
  onMissingGlyph?: (text: string) => void,
) {
  doc.registerFontkit(fontkit);
  // Full embedding is required: the custom CID map below points at original glyph IDs.
  const embedded = await doc.embedFont(bytes, { subset: false });
  const font = fontkit.create(bytes);
  const composite = createCompositeInvoiceFont(doc, font);
  const reference = doc.context.nextRef();
  const resources = new WeakMap<PDFPage, PDFName>();
  const entries: { glyph: number; unicode: string; width: number }[] = [];
  const cids = new Map<string, number>();
  const cidFor = (glyph: PositionedGlyph) => {
    const key = `${glyph.id}:${glyph.unicode}`;
    let cid = cids.get(key);
    if (cid === undefined) {
      cid = entries.length + 1;
      if (cid > 65535) {
        throw new Error('Invoice font character limit exceeded');
      }
      entries.push({ glyph: glyph.id, unicode: glyph.unicode, width: glyph.width });
      cids.set(key, cid);
    }
    return cid;
  };
  const measure = (text: string, size: number) =>
    (shape(font, text, onMissingGlyph).width * size) / font.unitsPerEm;
  return {
    measure,
    wrap(text: string, width: number, size: number): string[] {
      if (text.length > 10_000) {
        throw new InvoicePdfInputError();
      }
      const lines: string[] = [];
      const append = (line: string) => {
        if (lines.length >= 200) {
          throw new InvoicePdfInputError();
        }
        lines.push(line);
      };
      const paragraphs = invoiceText(text)
        .split(/\r\n|[\r\n\u2028\u2029]/)
        .flatMap(directionalParagraphs);
      for (const paragraph of paragraphs) {
        let line = '';
        for (const word of paragraph.split(/(\s+)/)) {
          if (measure(line + word, size) <= width) {
            line += word;
            continue;
          }
          if (line.trim()) {
            append(line.trim());
          }
          line = '';
          for (const { segment } of graphemes.segment(word.trimStart())) {
            if (line && measure(line + segment, size) > width) {
              append(line);
              line = '';
            }
            line += segment;
          }
        }
        append(line.trim());
      }
      return lines;
    },
    draw(
      page: PDFPage,
      input: string,
      options: { right: number; y: number; size: number; color?: RGB },
    ) {
      const text = invoiceText(input);
      const line = shape(font, text, onMissingGlyph);
      const scale = options.size / font.unitsPerEm;
      const left = options.right - line.width * scale;
      let resource = resources.get(page);
      if (!resource) {
        resource = page.node.newFontDictionary('InvoiceRTL', reference);
        resources.set(page, resource);
      }
      const color = options.color ?? { red: 0, green: 0, blue: 0 };
      const runs = new Map<number, PositionedGlyph[]>();
      for (const glyph of line.glyphs) {
        const run = runs.get(glyph.run) ?? [];
        run.push(glyph);
        runs.set(glyph.run, run);
      }
      for (const glyphs of runs.values()) {
        const unicode = glyphs.map((glyph) => glyph.unicode).join('');
        const direction = strongDirections(unicode);
        const token = unicode.trim();
        const pairs: Record<string, string> = {
          '(': ')',
          '[': ']',
          '{': '}',
          '«': '»',
          '‹': '›',
          '<': '>',
          '“': '”',
          '‘': '’',
          '"': '"',
          "'": "'",
        };
        const closing = pairs[token[0] ?? ''];
        // A separate searchable run prevents readers from merging the phone
        // with a long RTL label and reversing its groups during text extraction.
        const affected =
          isGroupedPhone(unicode) ||
          /[\u0660-\u0669\u06f0-\u06f9]/u.test(unicode) ||
          (direction.ltr && closing !== undefined && token.indexOf(closing, 1) > 0);
        if (
          !direction.rtl &&
          affected &&
          composite.draw(page, glyphs, { left, y: options.y, size: options.size, color })
        ) {
          continue;
        }
        page.pushOperators(
          beginText(),
          setFillingRgbColor(color.red, color.green, color.blue),
          setFontAndSize(resource, options.size),
        );
        const first = glyphs[0];
        if (first && glyphs.every((glyph) => glyph.y === first.y)) {
          // A complete horizontal run gives readers an explicit writing direction.
          // One text object per glyph lets page-level heuristics misclassify dense
          // invoice pages as vertical text. TJ preserves the shaped glyph positions.
          const pieces: (PDFHexString | number)[] = [];
          for (const [index, glyph] of glyphs.entries()) {
            pieces.push(PDFHexString.of(hexId(cidFor(glyph))));
            const next = glyphs[index + 1];
            if (next) {
              const adjustment = ((glyph.width - (next.x - glyph.x)) * 1000) / font.unitsPerEm;
              if (adjustment) {
                pieces.push(adjustment);
              }
            }
          }
          page.pushOperators(
            setTextMatrix(1, 0, 0, 1, left + first.x * scale, options.y + first.y * scale),
            PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [doc.context.obj(pieces)]),
          );
        } else {
          // Keep individually positioned combining marks at their shaped offsets.
          for (const glyph of glyphs) {
            page.pushOperators(
              setTextMatrix(1, 0, 0, 1, left + glyph.x * scale, options.y + glyph.y * scale),
              showText(PDFHexString.of(hexId(cidFor(glyph)))),
            );
          }
        }
        page.pushOperators(endText());
      }
    },
    finish() {
      composite.finish();
      const original = doc.context.lookup(embedded.ref, PDFDict);
      const descendants = original.lookup(PDFName.of('DescendantFonts'), PDFArray);
      const descendant = descendants.lookup(0, PDFDict).clone(doc.context);
      const gidMap = new Uint8Array((entries.length + 1) * 2);
      entries.forEach((entry, i) => {
        gidMap[(i + 1) * 2] = entry.glyph >> 8;
        gidMap[(i + 1) * 2 + 1] = entry.glyph & 255;
      });
      descendant.set(
        PDFName.of('CIDToGIDMap'),
        doc.context.register(doc.context.flateStream(gidMap)),
      );
      descendant.set(
        PDFName.of('W'),
        doc.context.obj([1, entries.map((entry) => (entry.width * 1000) / font.unitsPerEm)]),
      );
      const mappings = entries.map(
        (entry, i) =>
          `<${hexId(i + 1)}> <${PDFHexString.fromText(entry.unicode).asString().slice(4)}>`,
      );
      const blocks: string[] = [];
      for (let i = 0; i < mappings.length; i += 100) {
        const block = mappings.slice(i, i + 100);
        blocks.push(`${block.length} beginbfchar\n${block.join('\n')}\nendbfchar`);
      }
      const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /InvoiceUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
      const type0 = original.clone(doc.context);
      type0.set(PDFName.of('DescendantFonts'), doc.context.obj([doc.context.register(descendant)]));
      type0.set(PDFName.of('ToUnicode'), doc.context.register(doc.context.flateStream(cmap)));
      doc.context.assign(reference, type0);
    },
  };
}

export async function finishInvoiceFonts(
  doc: PDFDocument,
  fonts: Awaited<ReturnType<typeof createInvoiceFont>>[],
) {
  await doc.flush();
  fonts.forEach((font) => font.finish());
}
