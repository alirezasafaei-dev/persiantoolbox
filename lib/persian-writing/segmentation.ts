import { normalizeArabicToPersian } from './normalizeCharacters';

const graphemes = new Intl.Segmenter('fa', { granularity: 'grapheme' });

export function characterCount(text: string, includeSpaces = true) {
  let count = 0;
  for (const { segment } of graphemes.segment(text)) {
    if (includeSpaces || segment.trim()) {
      count++;
    }
  }
  return count;
}

export function shortenText(text: string, limit: number) {
  let count = 0;
  let boundary = 0;
  for (const { index } of graphemes.segment(text)) {
    if (++count === limit) {
      boundary = index;
    }
    if (count > limit) {
      return `${text.slice(0, boundary).trimEnd()}…`;
    }
  }
  return text;
}

export function normalizePersianText(text: string): string {
  return normalizeArabicToPersian(text.normalize('NFC'))
    .replace(/[\u064b-\u065f\u0670]|\u0640/gu, '')
    .replace(/[\s\u200b\ufeff]+/g, ' ')
    .trim();
}

// A word must have at least one letter. Preserve join boundaries inside a word.
export function tokenizePersian(text: string): string[] {
  const parts = normalizePersianText(text).match(
    /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:\u200c+[\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu,
  );
  return (parts ?? []).filter((part) => /\p{L}/u.test(part));
}

export function sentenceCount(text: string) {
  return text
    .replace(/(\p{Nd})\.(?=\p{Nd})/gu, '$1٫')
    .split(/[.!?؟…]+/)
    .filter((part) => /\p{L}/u.test(part)).length;
}
