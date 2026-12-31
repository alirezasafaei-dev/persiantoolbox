import { getToolByPathOrThrow } from '@/lib/tools-registry';
import { describe, it, expect } from 'vitest';
import {
  analyzeSeoTitle,
  buildFaqJsonLd,
  buildHowToJsonLd,
  buildLocalBusinessJsonLd,
  computePersianKeywordDensity,
  generateMetaDescriptions,
  serializeJsonLd,
  tokenizePersian,
} from '@/lib/seo-utils';

describe('Persian word boundaries, phrases and editing guidance', () => {
  it('counts letter-bearing words only, preserving internal half-spaces', () => {
    expect(tokenizePersian('سلام ، دنیا ! 😊')).toEqual(['سلام', 'دنیا']);
    expect(tokenizePersian('؟! ، ؛ ۱۲۳ 78.9 🌻')).toEqual([]);
    expect(tokenizePersian('كِتاب‌ها می‌روم نسخه۲ را')).toEqual([
      'کتاب‌ها',
      'می‌روم',
      'نسخه۲',
      'را',
    ]);
    expect(tokenizePersian('واژه\u200bبعدی')).toEqual(['واژه', 'بعدی']);
  });
  it('uses the entire token sequence and counts no individual tokens when a phrase is absent', () => {
    expect(computePersianKeywordDensity('کتاب کتابخانه كتاب، می‌روم 😊 ۱۲۳', 'کتاب')).toMatchObject(
      { totalWords: 4, keywordCount: 2, keywordDensity: 50 },
    );
    expect(computePersianKeywordDensity('آب سیب‌زمینی آب پرتقال', 'آب سیب')).toMatchObject({
      totalWords: 4,
      keywordCount: 0,
      keywordDensity: 0,
    });
    expect(computePersianKeywordDensity('وام مسکن، وام MS وام مسکن', 'وام مسکن')).toMatchObject({
      totalWords: 6,
      keywordCount: 2,
      keywordDensity: 33.3,
    });
    expect(computePersianKeywordDensity('کتاب فارسی', 'کتاب [فارسی')).toMatchObject({
      keywordCount: 1,
    });
    expect(computePersianKeywordDensity('®', '؟')).toMatchObject({
      totalWords: 0,
      keywordCount: 0,
      keywordDensity: 0,
    });
  });
  it('does not score punctuation as title content and matches normalized Persian text', () => {
    expect(analyzeSeoTitle('؟! '.repeat(16), 'خبر').score).toBe(0);
    expect(analyzeSeoTitle('عنوان كاربردي کتاب', 'کاربردی')).toMatchObject({
      hasPrimaryKeyword: true,
    });
    expect(analyzeSeoTitle('کتابخانه فارسی', 'کتاب').hasPrimaryKeyword).toBe(false);
  });
  it('does not pad short topics or split graphemes to force a target length', () => {
    const short = generateMetaDescriptions('وام', 'وام مسکن');
    expect(short).toHaveLength(3);
    for (const text of short) {
      expect(text).toContain('وام');
      expect(text).not.toContain('برای اطلاعات بیشتر کلیک کنید');
    }
    const s = generateMetaDescriptions(`تست ${'👨‍👩‍👧‍👦'.repeat(90)}`, 'کاربرد');
    expect(s).toHaveLength(3);
    for (const item of s) {
      expect(item).not.toMatch(/[\uD800-\uDFFF]/u);
      expect(item.replaceAll('👨‍👩‍👧‍👦', '')).not.toMatch(/[👨👩👧👦\u200d]/u);
    }
  });
});

describe('description quality for longer input', () => {
  it('keeps the final sentence whole and never splits a joined emoji to fit a long topic and keyword', () => {
    const samples = generateMetaDescriptions(
      `راهنمای مقایسه شرایط دریافت وام مسکن برای خانه جدید ${'👨‍👩‍👧‍👦'.repeat(60)}`,
      'نمونه بلند برای دریافت وام مسکن در روزهای سال',
    );
    for (const s of samples) {
      expect(s.endsWith('.')).toBe(true);
      expect(
        [...new Intl.Segmenter('fa', { granularity: 'grapheme' }).segment(s)].length,
      ).toBeLessThanOrEqual(160);
    }
  });
});

describe('schema builders preserve the supplied structure or reject invalid input', () => {
  it('rejects incomplete or empty questions without silently dropping records', () => {
    expect(() => buildFaqJsonLd([])).toThrow();
    expect(() =>
      buildFaqJsonLd([
        { q: 'پرسش', a: 'پاسخ' },
        { q: 'بعدی', a: '  ' },
      ]),
    ).toThrow();
    expect(() => buildFaqJsonLd([{ q: '', a: 'پاسخ' }])).toThrow();
  });
  it('encodes both angle brackets for embedding without changing imported text', () => {
    const literal = 'نمونه </script> و <b>واقعی</b> & \\u003c';
    for (const schema of [
      buildFaqJsonLd([{ q: 'آزمایش؟', a: literal }]),
      buildHowToJsonLd('آزمایش', '', [literal, 'دوم']),
      buildLocalBusinessJsonLd({ name: literal }),
    ]) {
      const text = serializeJsonLd(schema);
      expect(text).not.toMatch(/[<>]/u);
      expect(JSON.parse(text)).toStrictEqual(schema);
    }
  });
  it('requires a title and at least two complete steps', () => {
    expect(() => buildHowToJsonLd('', '', ['یک', 'دو'])).toThrow();
    expect(() => buildHowToJsonLd('راهنما', '', ['یک'])).toThrow();
    expect(() => buildHowToJsonLd('راهنما', '', ['یک', ' ', 'دو'])).toThrow();
  });
  it.each([
    { name: ' ' },
    { name: 'نمونه', url: 'relative' },
    { name: 'نمونه', telephone: 'abc' },
    { name: 'نمونه', postalCode: '۱' },
    { name: 'نمونه', openingHours: 'هرگز' },
    { name: 'نمونه', openingHours: '09:90-18:00' },
    { name: 'نمونه', openingHours: '25:00-20:00' },
  ])('rejects invalid supplied business fields %o', (data) => {
    expect(() => buildLocalBusinessJsonLd(data)).toThrow();
  });
  it('keeps individual address fields without street and normalizes digits without losing leading zero', () => {
    expect(
      buildLocalBusinessJsonLd({
        name: '  نمونه  ',
        postalCode: '۰۱۲۳۴۵۶۷۸۹',
        city: 'شهر نمونه',
        address: '',
        region: 'استان نمونه',
        openingHours: 'Mo-Fr ۰۹:۰۰-۱۸:۰۰',
      }),
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: 'نمونه',
      address: {
        '@type': 'PostalAddress',
        postalCode: '0123456789',
        addressLocality: 'شهر نمونه',
        addressRegion: 'استان نمونه',
      },
      openingHours: 'Mo-Fr 09:00-18:00',
    });
    expect(
      buildLocalBusinessJsonLd({ name: 'نام', postalCode: '۱۲۳۴۵۶۷۸۹۰' }).address?.postalCode,
    ).toBe('1234567890');
    expect(buildLocalBusinessJsonLd({ name: 'نام', url: ' ', telephone: ' ', city: ' ' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: 'نام',
    });
  });
});

describe('canonical tool metadata and consumers of the shared builders', () => {
  it.each(['/image-tools/image-background-remover', '/validation-tools/image-to-qr'])(
    'keeps the published how-to for %s',
    (path) => {
      const tool = getToolByPathOrThrow(path);
      const steps = tool.content?.steps ?? [];
      expect(steps.length).toBeGreaterThanOrEqual(2);
      const howTo = buildHowToJsonLd(tool.title, tool.description, steps);
      expect(howTo).toMatchObject({
        '@type': 'HowTo',
        step: steps.map((s, i) => ({ '@type': 'HowToStep', text: s.trim(), position: i + 1 })),
      });
    },
  );

  it('describes local link inspection without promising a reachability check', () => {
    const tool = getToolByPathOrThrow('/seo-tools/broken-link-checker');
    expect(tool.title).toContain('تحلیل لینک');
    expect(tool.title).not.toMatch(/لینک شکسته|Broken Link Checker/i);
    expect(tool.description).toMatch(
      /بدون (ارسال |بررسی |درخواست )?(درخواست|اتصال|شبکه|HTTP)|محلی/,
    );
  });
  it('keeps editorial guidance separate from ranking rules in the registry', () => {
    const density = getToolByPathOrThrow('/seo-tools/persian-keyword-density-checker');
    const meta = getToolByPathOrThrow('/seo-tools/meta-description-generator');
    expect(JSON.stringify(density.content)).not.toMatch(/چگالی طبیعی معمولاً|تا ۲٪/);
    expect(JSON.stringify(meta.content)).not.toContain('کاراکتری فارسی دریافت کنید');
  });
});

describe('safe editing of text and business fields', () => {
  it('does not turn numbers, punctuation or whitespace into relevant search terms', () => {
    expect(analyzeSeoTitle(' ۱۲۳   ، ۴۵.۶    ')).toMatchObject({ score: 0 });
    expect(generateMetaDescriptions('   ')).toEqual([]);
    expect(generateMetaDescriptions(' ، ؟! ')).toEqual([]);
    expect(computePersianKeywordDensity('سلام، کتاب‌ها و کتاب', '').totalWords).toBe(4);
  });
  it('does not join the two sides of a half-space for a partial keyword', () => {
    expect(computePersianKeywordDensity('کتاب‌ها کتابها کتاب کتابخانه', 'کتاب')).toMatchObject({
      keywordCount: 1,
      totalWords: 4,
    });
    expect(
      computePersianKeywordDensity('دانشگاهِ تهران در دانشگاه تهران', 'دانشگاه تهران'),
    ).toMatchObject({ keywordCount: 2, totalWords: 5 });
  });
  it('preserves all optional fields independently and rejects malformed numeric values', () => {
    const business = {
      name: ' نمونه ',
      region: ' استان نمونه ',
      country: 'IR',
      telephone: '+98 ۲۱ ۰۰۰۰ ۰۰۰۰',
      openingHours: 'Sa,Su ۰۸:۳۰-۱۶:۰۰',
      url: 'https://example.org/',
    };
    const json = buildLocalBusinessJsonLd(business);
    expect(json).toMatchObject({
      name: 'نمونه',
      address: { '@type': 'PostalAddress', addressRegion: 'استان نمونه', addressCountry: 'IR' },
      openingHours: 'Sa,Su 08:30-16:00',
      url: business.url,
    });
    expect(json.telephone?.replace(/\s+/g, '')).toBe('+982100000000');
    expect(buildLocalBusinessJsonLd({ name: 'نمونه', openingHours: 'Mo-Su' }).openingHours).toBe(
      'Mo-Su',
    );
    for (const invalid of [
      { telephone: '+' },
      { telephone: '۱' },
      { telephone: '123abc4567' },
      { postalCode: '۱۲۳۴۵۶۷۸۰الف' },
      { openingHours: 'Sa-Fr ۰۸:۰۰-۲۵:۹۹' },
      { openingHours: 'Sa-Foo 10:00-12:00' },
      { url: 'https://bad host' },
      { url: 'ftp://example.org' },
    ]) {
      expect(() => buildLocalBusinessJsonLd({ ...business, ...invalid })).toThrow();
    }
  });
});
