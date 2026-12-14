import { buildToolJsonLd } from '@/lib/seo-tools';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import RelatedTools from '@/components/ui/RelatedTools';

import { describe, expect, it } from 'vitest';
import { buildDefaultToolContent, toolsRegistry } from '@/lib/tools-registry';

describe('tool SEO default content factory', () => {
  it('covers every tool kind=tool with intro and faq', () => {
    const tools = toolsRegistry.filter((t) => t.kind === 'tool');
    expect(tools.length).toBeGreaterThan(50);
    for (const tool of tools) {
      expect(tool.content?.intro?.length ?? 0).toBeGreaterThan(40);
      expect(tool.content?.faq?.length ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it('builds unique-ish intros from title/description', () => {
    const a = buildDefaultToolContent({
      title: 'شمارنده کلمات',
      description: 'شمارش کلمات و کاراکتر فارسی',
      category: { id: 'text-tools', name: 'ابزارهای متنی', path: '/text-tools' },
      tier: 'Offline-Guaranteed',
      kind: 'tool',
    });
    const b = buildDefaultToolContent({
      title: 'محاسبه وام',
      description: 'اقساط و سود وام بانکی',
      category: { id: 'finance-tools', name: 'ابزارهای مالی', path: '/tools' },
      tier: 'Offline-Guaranteed',
      kind: 'tool',
    });
    expect(a.intro).toContain('شمارنده کلمات');
    expect(b.intro).toContain('محاسبه وام');
    expect(a.intro).not.toEqual(b.intro);
  });
});
it('keeps registry copy and category links free of repetition and editing notes', () => {
  for (const tool of toolsRegistry.filter((t) => t.kind === 'tool')) {
    const related =
      tool.category &&
      renderToStaticMarkup(
        createElement(RelatedTools, { currentPath: tool.path, category: tool.category }),
      );
    expect(JSON.stringify(tool.content) + related, tool.path).not.toMatch(
      /رایگان\s+رایگان|ابزارهای\s+ابزارهای|ادعاهای مطلق/,
    );
  }
});

it('limits generated instructions to supported capabilities and matches schema to the guide', () => {
  for (const tool of toolsRegistry.filter((t) => t.kind === 'tool')) {
    const generated = buildDefaultToolContent(tool);
    const instructions = JSON.stringify([
      generated.steps,
      generated.sections,
      generated.tips,
      generated.faq?.filter(({ answer }) => answer !== tool.description),
    ]);
    expect(instructions, tool.path).not.toMatch(/واترمارک|ارتقایی|دانلود کنید|ادعاهای مطلق/);
    if (tool.category?.id === 'date-tools') expect(instructions).not.toMatch(/فایل|خروجی حرفه‌ای/);
    const graph = buildToolJsonLd(tool)['@graph'] as Record<string, unknown>[];
    expect(graph.find((n) => n['@type'] === 'FAQPage')?.['mainEntity'], tool.path).toEqual(
      tool.content?.faq?.map(({ question, answer }) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    );
  }
});
