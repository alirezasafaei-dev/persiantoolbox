import { describe, expect, it } from 'vitest';
import { getPostBySlug } from '@/lib/blog';
import { elementText, htmlElements } from '@/lib/seo-markup';
import laws from '@/data/salary-laws/v1.json';

const wage = '2026-06-25-salary-1405-guide';
const payslip = '2026-07-25-salary-guide-1405';
const fa = new Intl.NumberFormat('fa-IR');
const dailyRial = laws.review.dailyMinimumWageRial;
const housing = laws.years['2026'].housingAllowance;

describe('1405 worker pay guides', () => {
  it('derives base pay for each paid day count without mixing rials and tomans', () => {
    const post = getPostBySlug(wage);
    expect(post.contentHtml).toContain(laws.review.sourceUrl);
    expect(post.contentHtml).toContain(`${fa.format(dailyRial)} ریال`);
    const table = htmlElements(post.contentHtml, ['td']).map(elementText);
    expect(table).toEqual(
      [29, 30, 31].flatMap((days) => [
        `${fa.format(days)} روز`,
        fa.format((days * dailyRial) / 10),
      ]),
    );
    expect(post.contentHtml).toContain(`${fa.format((30 * dailyRial) / 10 + housing)} تومان`);
    const answers = post.faq.map(({ answer }) => answer).join(' ');
    expect(answers).toContain(`${fa.format((30 * dailyRial) / 10)} تومان`);
    expect(post.content + answers).not.toMatch(
      /۲۵٪ حداقل دستمزد|۲۳[٬,]۹۴۰[٬,]۰۰۰|۳۲[٬,]۴۹۴[٬,]۲۰۰/,
    );
  });

  it.each([
    [wage, '2026-06-25', payslip],
    [payslip, '2026-07-02', wage],
  ] as const)(
    'keeps %s on the original route with a sourced monthly housing amount',
    (slug, date, related) => {
      const post = getPostBySlug(slug);
      expect(post.date).toBe(date);
      expect(post.published).toBe(true);
      expect(post.contentHtml).toContain(laws.review.deductions.housing.sourceUrl);
      expect(post.contentHtml).toContain(`${fa.format(housing)} تومان`);
      expect(post.contentHtml).toContain('href="/salary"');
      expect(post.contentHtml).toContain(`href="/blog/${related}"`);
      expect(post.contentHtml).not.toContain('<h1');
      expect(post.content + JSON.stringify(post.faq)).not.toMatch(
        /درصدی از حقوق پایه|صندوق کارگران|۴[٬,]۵۰۰[٬,]۰۰۰/,
      );
      expect(post.faq.length).toBeGreaterThan(0);
      for (const { question, answer } of post.faq) {
        expect(question).toMatch(/؟$/);
        expect(question).not.toMatch(/[:.]؟$/);
        expect(answer).not.toMatch(/:\.$/);
      }
    },
  );

  it('checks the deposit against the stated example without deriving a tax rate', () => {
    const { contentHtml, faq } = getPostBySlug(payslip);
    const gross = 50_000_000;
    const deductions = 4_600_000;
    const deposited = 45_100_000;
    const net = gross - deductions;
    const amounts = htmlElements(contentHtml, ['td'])
      .filter((_, i) => i % 2 === 1)
      .map(elementText);
    expect(amounts).toEqual([gross, deductions, net, deposited, net - deposited].map(fa.format));
    // Start an LTR run outside the copied formula so "=" stays on the left in RTL prose.
    expect(contentHtml).toContain('\u200e<code>=B2-C2-D2</code>');
    expect(faq.map((item) => item.answer).join(' ')).toContain(`${fa.format(housing)} تومان`);
  });
});
