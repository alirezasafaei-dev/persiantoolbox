import { describe, expect, it } from 'vitest';
import { markdownCell, parseJsonLd, toNumber } from '@/scripts/quality/report-values.mjs';

describe('quality report values', () => {
  it('recognizes grouped numbers and a single terminal percent marker', () => {
    expect(toNumber(' 1,234.5% ')).toBe(1234.5);
    expect(toNumber('5.8')).toBe(5.8);
    expect(toNumber('1%2')).toBe(0);
    expect(toNumber('25%%')).toBe(0);
    expect(toNumber(undefined)).toBe(0);
  });
  it('preserves valid JSON strings and decodes escaped JSON at most once', () => {
    expect(parseJsonLd('{"title":"A &amp; B &quot;"}')).toEqual({ title: 'A &amp; B &quot;' });
    expect(parseJsonLd('{&quot;title&quot;:&#34;A &amp;lt; B &lt; C &gt;&#34;}')).toEqual({
      title: 'A &lt; B < C >',
    });
    expect(() => parseJsonLd('{&amp;quot;k&amp;quot;:0}')).toThrow();
    expect(() => parseJsonLd('{')).toThrow();
  });
  it('keeps pipes, new lines, markup and backslashes inside one Markdown cell', () => {
    expect(markdownCell('a|b|c')).toBe('a\\|b\\|c');
    expect(markdownCell('a\\|b\r\n<c>&')).toBe('a\\\\\\|b &lt;c&gt;&amp;');
    expect(markdownCell(null)).toBe('');
  });
});
