import { characterCount, shortenText, tokenizePersian } from '@/lib/persian-writing/segmentation';

// Common Persian stopwords for density analysis (small curated list)
export const PERSIAN_STOPWORDS = new Set([
  'و',
  'در',
  'به',
  'از',
  'که',
  'این',
  'است',
  'را',
  'با',
  'های',
  'برای',
  'شد',
  'شدند',
  'می',
  'کرد',
  'کند',
  'بود',
  'باشد',
  'شد',
  'شده',
  'آن',
  'های',
  'یک',
  'دو',
  'سه',
  'چهار',
  'پنج',
  'شش',
  'هفت',
  'هشت',
  'نه',
  'ده',
  'یا',
  'هم',
  'نیز',
  'اما',
  'اگر',
  'تا',
  'هر',
  'همه',
  'ما',
  'شما',
  'آنها',
  'من',
  'تو',
  'او',
  'آن',
  'اینها',
  'مثل',
  'مانند',
  'بین',
  'روی',
  'زیر',
  'بالا',
  'پیش',
  'پس',
  'کنید',
  'کنم',
  'کردن',
  'دادن',
  'گرفتن',
  'آمدن',
  'رفتن',
  'شدن',
  'بودن',
  'داشتن',
  'کرد',
  'شد',
  'می‌شود',
  'می‌کند',
  'می‌باشد',
  'نیست',
  'نیستند',
]);

export function filterStopwords(words: string[]): string[] {
  return words.filter((w) => !PERSIAN_STOPWORDS.has(w) && w.length > 1);
}

export type KeywordDensityResult = {
  totalWords: number;
  totalChars: number;
  uniqueWords: number;
  topTerms: Array<{ term: string; count: number; density: number }>;
  keyword?: string;
  keywordCount?: number;
  keywordDensity?: number;
};

export function computePersianKeywordDensity(
  text: string,
  customKeyword?: string,
): KeywordDensityResult {
  const words = tokenizePersian(text);
  const filtered = filterStopwords(words);
  const totalWords = words.length;
  const totalChars = characterCount(text, false);

  const freq = new Map<string, number>();
  for (const w of filtered) {
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }

  const topTerms = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([term, count]) => ({
      term,
      count,
      density: totalWords > 0 ? Math.round((count / totalWords) * 1000) / 10 : 0,
    }));

  const result: KeywordDensityResult = {
    totalWords,
    totalChars,
    uniqueWords: freq.size,
    topTerms,
  };

  if (customKeyword?.trim()) {
    const count = countPhrase(words, customKeyword);
    result.keyword = customKeyword.trim();
    result.keywordCount = count;
    result.keywordDensity = totalWords ? Math.round((1000 * count) / totalWords) / 10 : 0;
  }
  return result;
}

// Compare whole words and count non-overlapping phrases. Never interpret input as a pattern.
function countPhrase(words: string[], phrase: string) {
  const needle = tokenizePersian(phrase).join(' ').toLowerCase();
  if (!needle) {
    return 0;
  }
  const source = ` ${words.join(' ').toLowerCase()} `;
  const target = ` ${needle} `;
  let count = 0;
  let offset = source.indexOf(target);
  while (offset !== -1) {
    count++;
    offset = source.indexOf(target, offset + target.length - 1);
  }
  return count;
}
export type TitleAnalysis = {
  score: number;
  length: number;
  lengthStatus: 'short' | 'good' | 'long';
  hasPrimaryKeyword: boolean;
  hasBrandSeparator: boolean;
  duplicateSeparators: boolean;
  recommendations: string[];
};

export function analyzeSeoTitle(title: string, primaryKeyword?: string): TitleAnalysis {
  const t = (title || '').trim();
  const len = characterCount(t);
  const words = tokenizePersian(t);
  let lengthStatus: TitleAnalysis['lengthStatus'] = 'good';
  let score = 70;

  if (len < 30) {
    lengthStatus = 'short';
    score -= 15;
  } else if (len > 70) {
    lengthStatus = 'long';
    score -= 10;
  } else if (len < 40 || len > 60) {
    score -= 5;
  }

  const hasPrimaryKeyword = countPhrase(words, primaryKeyword ?? '') > 0;
  if (primaryKeyword?.trim()) {
    if (hasPrimaryKeyword) {
      score += 10;
    } else {
      score -= 10;
    }
  }

  const separators = (t.match(/[|–—-]/g) ?? []).length;
  const hasBrandSeparator = separators > 0;
  const duplicateSeparators = separators > 1;

  if (duplicateSeparators) {
    score -= 8;
  }
  if (hasBrandSeparator && !duplicateSeparators) {
    score += 5;
  }

  const recs: string[] = [];
  if (!words.length) {
    return {
      score: 0,
      length: len,
      lengthStatus,
      hasPrimaryKeyword,
      hasBrandSeparator,
      duplicateSeparators,
      recommendations: ['عنوان باید دست‌کم یک واژه داشته باشد.'],
    };
  }
  if (lengthStatus === 'short') {
    recs.push('اگر موضوع روشن نیست، جزئیات مشخصی به عنوان اضافه کنید.');
  }
  if (lengthStatus === 'long') {
    recs.push('عنوان بلند است و ممکن است کامل نمایش داده نشود. بخش مهم را زودتر بیاورید.');
  }
  if (primaryKeyword && !hasPrimaryKeyword) {
    recs.push('کلمه کلیدی اصلی را در عنوان بگنجانید (ترجیحاً نزدیک ابتدا).');
  }
  if (duplicateSeparators) {
    recs.push('از تکرار جداکننده‌ها (| یا -) اجتناب کنید.');
  }
  if (!hasBrandSeparator && len > 40) {
    recs.push('برای برند از جداکننده مثل | یا - استفاده کنید.');
  }
  if (recs.length === 0) {
    recs.push('عنوان خوب به نظر می‌رسد.');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score,
    length: len,
    lengthStatus,
    hasPrimaryKeyword,
    hasBrandSeparator,
    duplicateSeparators,
    recommendations: recs,
  };
}

export function generateMetaDescriptions(topic: string, keyword?: string): string[] {
  const title = topic.trim().replace(/\s+/g, ' ');
  if (!tokenizePersian(title).length) {
    return [];
  }
  const input = (keyword ?? '').trim().replace(/\s+/g, ' ');
  const term = tokenizePersian(input).length ? shortenText(input, 32) : '';
  const base = shortenText(title, 67);
  const focus = term && !countPhrase(tokenizePersian(base), term) ? ` با تمرکز بر ${term}` : '';
  const topicLine = base + focus;
  if (characterCount(topicLine) > 68) {
    return [
      `راهنمای ${topicLine}. نکته‌های مهم پیش از شروع را بخوانید.`,
      `${topicLine}. مراحل و نکته‌های مهم را مرور کنید.`,
      `مروری بر ${topicLine} و راه‌های شروع کار.`,
    ];
  }
  return [
    `راهنمای فارسی ${topicLine}. نکته‌های مهم را مرور کنید و ببینید برای شروع چه اطلاعاتی لازم دارید.`,
    `${topicLine}. با مراحل کار آشنا شوید، جزئیات را بررسی کنید و پاسخ پرسش‌های رایج را بخوانید.`,
    `برای ${topicLine} از کجا شروع کنیم؟ نکات کاربردی، روش انجام کار و اشتباه‌های رایج را مرور کنید.`,
  ];
}
