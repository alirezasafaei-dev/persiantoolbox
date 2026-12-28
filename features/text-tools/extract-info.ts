import { toEnglishDigits } from '@/shared/utils/numbers';

const urlPattern = /https?:\/\/[^\s<>{}|\\"'«»،؛\u0060[\]]+/i;
const emailPattern = /[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,63}/i;
const phonePattern =
  /(?:\+98|0098|0)[ -]?(?:9\d{2}[ -]?\d{3}[ -]?\d{4}|[1-8]\d[ -]?\d{4}[ -]?\d{4})(?!\d|[.,]\d)/;
const numberPattern = /[+\-−]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)/;

// Match each span once so digits inside a URL, email or telephone are not counted again.
const tokens = new RegExp(
  [urlPattern, emailPattern, phonePattern, numberPattern].map((r) => `(${r.source})`).join('|'),
  'gi',
);

function trimUrl(url: string) {
  let balance = 0;
  for (const c of url) {
    if (c === '(') {
      balance++;
    } else if (c === ')') {
      balance--;
    }
  }
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1] ?? '';
    if (ch === ')' && balance < 0) {
      balance++;
    } else if (!'.,;:!?؟،؛…'.includes(ch)) {
      break;
    }
    end--;
  }
  return url.slice(0, end);
}

export function extractInfo(text: string) {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const urls = new Set<string>();
  const numbers = new Set<string>();
  // The mapped digits and separators are all single code units. Copy the original span verbatim.
  for (const hit of toEnglishDigits(text).matchAll(tokens)) {
    const original = text.slice(hit.index, hit.index + hit[0].length);
    if (hit[1]) {
      urls.add(trimUrl(original));
    } else if (hit[2]) {
      emails.add(original);
    } else if (hit[3]) {
      phones.add(original);
    } else {
      numbers.add(original);
    }
  }
  return { emails: [...emails], phones: [...phones], urls: [...urls], numbers: [...numbers] };
}
