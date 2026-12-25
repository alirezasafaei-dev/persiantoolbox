import { describe, expect, it } from 'vitest';
import { getWeekdayName, jalaliToGregorian } from '@/features/date-tools/date-tools.logic';
import { getIslamicHoliday, getJalaliHoliday } from '@/features/date-tools/holidays';
import { getPostBySlug } from '@/lib/blog';
import { getCategoryCatalogEntry } from '@/lib/category-catalog';
import { getHomeSearchIntents } from '@/lib/home-copy';
import { getCategoryContent, getToolByPathOrThrow } from '@/lib/tools-registry';

describe('Date tool guidance', () => {
  it('distinguishes conversion from lunar holiday lookup at each entry point', () => {
    const home = getHomeSearchIntents().find(({ href }) => href === '/date-tools/shamsi-gregorian');
    const category = getCategoryCatalogEntry('date-tools');
    const guide = getCategoryContent('date-tools');
    const hub = getToolByPathOrThrow('/date-tools');

    expect(home?.intent).toContain('میلادی');
    expect(home?.intent).not.toContain('قمری');
    expect(category?.tagline).not.toContain('قمری');
    expect(category?.description).not.toContain('قمری');
    expect([...(guide?.keywords ?? []), ...(hub.keywords ?? [])].join(' ')).not.toMatch(
      /تبدیل تاریخ (?:شمسی به )?قمری/,
    );
    expect(guide?.faq).toEqual(hub.content?.faq);
    expect(guide?.faq.some(({ answer }) => /تعطیلات.*تاریخ قمری/.test(answer))).toBe(true);
  });

  it.each([
    '2026-06-03-date-tools-complete',
    '2026-06-05-date-tools-pillar',
    '2026-06-23-age-calculator-guide',
    '2026-06-24-persian-calendar-guide',
    '2026-06-28-date-tools-complete-guide',
    '2026-07-20-persiantoolbox-100-free-persian-tools',
  ])('keeps %s consistent with the available calendar modes', (slug) => {
    const post = getPostBySlug(slug);
    const copy = [
      post.title,
      post.description,
      post.coverAlt,
      post.content,
      ...post.faq.map(({ question, answer }) => `${question} ${answer}`),
    ].join('\n');

    expect(copy).not.toMatch(
      /تبدیل (?:میان )?(?:تاریخ )?شمسی، میلادی و قمری|سن (?:شما را )?به (?:هر )?سه تقویم|سن قمری|آیا تبدیل قمری دقیق است|تاریخ قمری =|۶۲۱-۶۲۲ روز|تمام تعطیلات رسمی ایران را/,
    );
    expect(new Set(post.faq.map(({ answer }) => answer)).size).toBe(post.faq.length);
  });

  it('agrees with the verified 1405 Nowruz example in both guides', () => {
    const first = jalaliToGregorian(1405, 1, 1);
    expect(first).toEqual({ year: 2026, month: 3, day: 21 });
    expect(getWeekdayName(first)).toBe('شنبه');
    expect(getWeekdayName(jalaliToGregorian(1405, 1, 12))).toBe('چهارشنبه');
    expect(getJalaliHoliday({ year: 1405, month: 1, day: 1 })?.title).toBe('نوروز، عید فطر');
    expect(getIslamicHoliday({ year: 1447, month: 10, day: 1 })?.title).toBe('نوروز، عید فطر');
    for (const slug of ['2026-06-03-date-tools-complete', '2026-06-05-date-tools-pillar']) {
      const { content } = getPostBySlug(slug);
      expect(content).toContain('شنبه ۱ فروردین ۱۴۰۵');
      expect(content).toContain('۲۱ مارس ۲۰۲۶');
      expect(content).not.toContain('جمعه ۱ فروردین ۱۴۰۵');
    }
  });
});
