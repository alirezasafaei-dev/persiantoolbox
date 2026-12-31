'use client';

import { useState, useMemo } from 'react';
import CopyResultButton from '@/shared/ui/CopyResultButton';
import { Card } from '@/components/ui';

type CaseType = 'upper' | 'lower' | 'title' | 'sentence' | 'toggle';

const abbreviations = new Set([
  'API',
  'PDF',
  'URL',
  'HTML',
  'CSS',
  'JSON',
  'HTTP',
  'HTTPS',
  'ID',
  'OK',
  'UI',
  'UX',
  'SEO',
  'AI',
  'USB',
  'SQL',
  'XML',
  'CSV',
]);

function formatWords(text: string, title: boolean) {
  let initial = true;
  return text.replace(
    /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\u200c][\p{L}\p{N}\p{M}]+)*|[.!?؟…\r\n\u2028\u2029]/gu,
    (word: string, index: number) => {
      if (/^[.!?؟…\r\n\u2028\u2029]/u.test(word)) {
        if (
          word !== '.' ||
          !/\p{Nd}/u.test(text.charAt(index - 1)) ||
          !/\p{Nd}/u.test(text.charAt(index + 1))
        ) {
          initial = true;
        }
        return word;
      }
      const capital = title || initial;
      initial = false;
      if (abbreviations.has(word)) {
        return word;
      }
      const lower = word.toLowerCase();
      return capital ? lower.replace(/^./u, (c) => c.toUpperCase()) : lower;
    },
  );
}

function convertCase(text: string, caseType: CaseType): string {
  switch (caseType) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
    case 'sentence':
      return formatWords(text, caseType === 'title');
    case 'toggle':
      return text
        .split('')
        .map((c: string) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))
        .join('');
  }
}

export default function CaseConverterPage() {
  const [text, setText] = useState('');
  const [caseType, setCaseType] = useState<CaseType>('upper');

  const result = useMemo(() => {
    if (!text) {
      return '';
    }
    return convertCase(text, caseType);
  }, [text, caseType]);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-info-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            تبدیل حروف (Case Converter)
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            حالت عنوانی حرف اول هر واژه و حالت جمله‌ای ابتدای جمله و سطر را بزرگ می‌کند. بقیهٔ حروف
            کوچک می‌شوند. مخفف‌های شناخته‌شده مثل API و PDF در صورت ورود با حروف بزرگ حفظ می‌شوند.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          { value: 'upper' as CaseType, label: 'بزرگ (UPPER)' },
          { value: 'lower' as CaseType, label: 'کوچک (lower)' },
          { value: 'title' as CaseType, label: 'عنوانی (Title)' },
          { value: 'sentence' as CaseType, label: 'جمله‌ای (Sentence)' },
          { value: 'toggle' as CaseType, label: 'معکوس (tOGGLE)' },
        ].map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setCaseType(opt.value)}
            aria-pressed={caseType === opt.value}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${caseType === opt.value ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 space-y-2">
          <label htmlFor="case-input" className="text-sm font-semibold text-(--text-primary)">
            ورودی
          </label>
          <textarea
            id="case-input"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="متن خود را اینجا بنویسید..."
            className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) placeholder:text-(--text-muted) focus:border-primary focus:outline-hidden resize-y"
            aria-label="متن ورودی"
          />
        </Card>
        <Card className="p-4 space-y-2">
          <label htmlFor="case-output" className="text-sm font-semibold text-(--text-primary)">
            خروجی
          </label>
          <textarea
            id="case-output"
            rows={6}
            readOnly
            value={result}
            className="w-full rounded-md border border-(--border-light) bg-(--bg-subtle) p-3 text-(--text-primary)"
            aria-label="متن خروجی"
          />
          {result ? <CopyResultButton value={result} label="کپی نتیجه" /> : null}
        </Card>
      </div>
    </div>
  );
}
