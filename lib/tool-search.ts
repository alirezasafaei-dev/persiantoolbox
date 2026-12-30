import { toolsRegistry, type ToolEntry } from '@/lib/tools-registry';

const synonyms: Record<string, string[]> = {
  عکس: ['تصویر', 'image', 'photo'],
  تصویر: ['عکس', 'image', 'photo'],
  'کم کردن حجم': ['فشرده سازی', 'compression', 'compress'],
  'فشرده سازی': ['کاهش حجم', 'فشرده\u200cسازی', 'compression', 'compress'],
  'فشرده\u200cسازی': ['کاهش حجم', 'فشرده سازی', 'compression', 'compress'],
  'کاهش حجم': ['فشرده سازی', 'compression', 'compress'],
  قسط: ['وام', 'loan', 'installment'],
  وام: ['قسط', 'loan', 'installment'],
  پی‌دی‌اف: ['pdf', 'PDF'],
  pdf: ['PDF', 'پی‌دی‌اف'],
  'تاریخ شمسی': ['تبدیل تاریخ', 'shamsi', 'persian date'],
  'تبدیل تاریخ': ['تاریخ شمسی', 'date conversion'],
  'عدد به حروف': ['حروف', 'number to words', 'تبدیل عدد'],
  حروف: ['عدد به حروف', 'number to words'],
  ادغام: ['ترکیب', 'merge', 'combine'],
  ترکیب: ['ادغام', 'merge', 'combine'],
  تقسیم: ['split', 'جدا کردن'],
  رمزگذاری: ['امنیت', 'decrypt', 'security', 'حذف رمز'],
  امنیت: ['رمزگذاری', 'decrypt', 'security', 'حذف رمز'],
  واترمارک: ['watermark', 'نشان آبی'],
  'تبدیل فرمت': ['convert', 'تغییر فرمت'],
  'حروف فارسی': ['تبدیل عدد', 'persian numbers'],
  حقوق: ['salary', 'دستمزد', 'wage', 'فیش حقوقی', 'محاسبه حقوق'],
  'فیش حقوقی': ['حقوق', 'salary', 'payslip'],
  سود: ['interest', 'بهره', 'سود بانکی'],
  'سود بانکی': ['سود', 'interest', 'سپرده'],
  تقویم: ['calendar', 'تاریخ'],
  مالیات: ['tax', 'مالیات بر درآمد', 'tax-calculator'],
  بیمه: ['insurance', 'بیمه تأمین اجتماعی', 'سهم بیمه'],
  OCR: ['تشخیص متن', 'استخراج متن', 'text recognition', 'تبدیل عکس به متن'],
  'تشخیص متن': ['OCR', 'استخراج متن', 'text recognition'],
  رزومه: ['cv', 'resume', 'résumé'],
  QR: ['qr code', 'بارکد', 'کد پاسخ سریع', 'ابزار QR'],
  WebP: ['وب پی'],
  بارکد: ['QR', 'qr code'],
  امضا: ['signature', 'امضای دیجیتال'],
  'تبدیل عدد': ['عدد به حروف', 'number to words'],
  'کد ملی': ['کد ملی', 'national id', 'اعتبارسنجی کد ملی'],
  رمز: ['password', 'password generator', 'تولید رمز عبور'],
  'تولید رمز': ['password', 'password generator', 'رمز عبور'],
  'رمز عبور': ['password', 'تولید رمز'],
  JSON: ['json formatter', 'json validator', 'فرمت JSON'],
  Base64: ['base64 encode', 'base64 decode', 'کدگذاری'],
  پس‌زمینه: ['background removal', 'حذف پس‌زمینه', 'حذف بکگراند'],
  'حذف پس‌زمینه': ['background removal', 'پس‌زمینه'],
  'وام مسکن': ['mortgage', 'وام خرید مسکن', 'محاسبه وام'],
  مهریه: ['mahr', 'mahrieh', 'نرخ روز مهریه'],
  'نرخ ارز': ['currency', 'دلار', 'یورو', 'ارز'],
  دلار: ['dollar', 'نرخ ارز', 'دلار آمریکا'],
};

export function normalizeToolSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\p{M}ـ]/gu, '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/پی *دی *اف/g, 'pdf');
}

const alternatives = new Map<string, Set<string>>();
for (const [key, words] of Object.entries(synonyms)) {
  const group = [key, ...words].map(normalizeToolSearchText);
  for (const word of group) {
    const same = alternatives.get(word) ?? new Set<string>();
    for (const entry of group) {
      if (word !== entry) {
        same.add(entry);
      }
    }
    alternatives.set(word, same);
  }
}

// Keep a conversion's direction and the rest of the phrase when substituting
// an image synonym. Matching two isolated words would rank both routes alike.
function phrase(text: string) {
  const words = text.split(' ');
  const pdf = words.includes('pdf');
  return words
    .map((word) => {
      if (
        ['عکس', 'تصویر', 'image', 'photo'].includes(word) ||
        (pdf && ['png', 'jpg', 'jpeg'].includes(word))
      ) {
        return 'تصویر';
      }
      if (word === 'to') {
        return 'به';
      }
      return word;
    })
    .join('');
}
type SearchFields = { title: string; description: string; keywords: string[]; category: string };
function searchable(tool: ToolEntry): SearchFields {
  return {
    title: normalizeToolSearchText(tool.title.replace(' - جعبه ابزار فارسی', '')),
    description: normalizeToolSearchText(tool.description),
    keywords: (tool.keywords ?? []).map(normalizeToolSearchText),
    category: normalizeToolSearchText(tool.category?.name ?? ''),
  };
}
const indexed = new WeakMap<ToolEntry, SearchFields>();
function scoreMatch(tool: ToolEntry, query: string, terms: Set<string>, compact: string): number {
  let fields = indexed.get(tool);
  if (!fields) {
    fields = searchable(tool);
    indexed.set(tool, fields);
  }
  const { title, description, keywords, category } = fields;
  const titlePhrase = phrase(title);
  const matchesTitle = titlePhrase.includes(compact);
  const matchesKeyword = keywords.some((word) => phrase(word) === compact);
  let score = 0;
  if (title === query) {
    score = 180;
  } else if (matchesKeyword) {
    score = 165;
  } else if (title.includes(query)) {
    score = 145;
  } else if (matchesTitle) {
    score = 125;
  } else if (keywords.some((term) => term.includes(query))) {
    score = 95;
  } else if (phrase(description).includes(compact)) {
    score = 70;
  } else if (category.includes(query)) {
    score = 55;
  }
  if (title.startsWith(query)) {
    score += 8;
  }
  // Synonyms supply fallback matches. A broad alias must not swamp the phrase.
  let fallback = 0;
  for (const term of terms) {
    const weight =
      (title.includes(term) ? 12 : 0) +
      (keywords.some((word) => word.includes(term)) ? 8 : 0) +
      (description.includes(term) ? 5 : 0) +
      (category.includes(term) ? 3 : 0);
    fallback = Math.max(fallback, weight);
  }
  // A direct tool match should precede its category's identical keyword.
  return score + fallback + (score > 0 && tool.kind === 'tool' ? 30 : 0);
}

export function searchTools(
  tools: ToolEntry[] = toolsRegistry,
  query: string,
  limit = 8,
): ToolEntry[] {
  const normalized = normalizeToolSearchText(query);
  if (!normalized || limit <= 0) {
    return [];
  }
  const compact = phrase(normalized);
  const terms = new Set([normalized, ...(alternatives.get(normalized) ?? [])]);
  const results: Array<{ tool: ToolEntry; score: number }> = [];
  for (const tool of tools) {
    if (!tool.indexable) {
      continue;
    }
    const score = scoreMatch(tool, normalized, terms, compact);
    if (score > 0) {
      results.push({ tool, score });
    }
  }
  results.sort((a, b) => b.score - a.score || a.tool.path.localeCompare(b.tool.path, 'en'));
  return results.slice(0, limit).map((result) => result.tool);
}
