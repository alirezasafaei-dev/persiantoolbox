'use client';

import { useState, useMemo } from 'react';
import CopyResultButton from '@/shared/ui/CopyResultButton';
import { Card } from '@/components/ui';

type Mode = 'single' | 'all' | 'extra' | 'trailing' | 'leading';

function removeSpaces(text: string, mode: Mode): string {
  switch (mode) {
    case 'all':
      return text.replace(/\s/g, '');
    case 'extra':
      return text.replace(/[\p{Zs}\t]+/gu, ' ').replace(/^ | $/gm, '');
    case 'single':
      return text.replace(/\s+/g, ' ').trim();
    case 'trailing':
      return text.replace(/[ \t]+$/gm, '');
    case 'leading':
      return text.replace(/^[ \t]+/gm, '');
  }
}

export default function RemoveSpacesPage() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<Mode>('extra');

  const result = useMemo(() => {
    if (!text) {
      return '';
    }
    return removeSpaces(text, mode);
  }, [text, mode]);

  const stats = useMemo(() => {
    const removed = text.length - result.length;
    return { removed, percent: text.length > 0 ? ((removed / text.length) * 100).toFixed(1) : '0' };
  }, [text, result]);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-warning-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            حذف فاصله‌های اضافی
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            حالت پیش‌فرض سطرها و نیم‌فاصله‌ها را حفظ می‌کند. «تک‌خطی» سطرها را با فاصله به هم وصل
            می‌کند. «همه فاصله‌ها» فاصله‌ها و شکست سطرها را حذف می‌کند.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          { value: 'extra' as Mode, label: 'فاصله‌های اضافی' },
          { value: 'single' as Mode, label: 'تک‌خطی کردن متن' },
          { value: 'all' as Mode, label: 'همه فاصله‌ها' },
          { value: 'trailing' as Mode, label: 'فاصله انتهای خط' },
          { value: 'leading' as Mode, label: 'فاصله ابتدای خط' },
        ].map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setMode(opt.value)}
            aria-pressed={mode === opt.value}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${mode === opt.value ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 space-y-2">
          <label htmlFor="spaces-input" className="text-sm font-semibold text-(--text-primary)">
            ورودی
          </label>
          <textarea
            id="spaces-input"
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="متن خود را اینجا بنویسید..."
            className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) placeholder:text-(--text-muted) focus:border-primary focus:outline-hidden resize-y font-mono text-sm"
            aria-label="متن ورودی"
          />
        </Card>
        <Card className="p-4 space-y-2">
          <label htmlFor="spaces-output" className="text-sm font-semibold text-(--text-primary)">
            خروجی
          </label>
          <textarea
            id="spaces-output"
            rows={8}
            readOnly
            value={result}
            className="w-full rounded-md border border-(--border-light) bg-(--bg-subtle) p-3 text-(--text-primary) font-mono text-sm"
            aria-label="متن خروجی"
          />
          {text ? (
            <div className="flex items-center justify-between text-xs text-(--text-muted)">
              <span>
                حذف شده: {stats.removed.toLocaleString('fa')} کاراکتر ({stats.percent}%)
              </span>
              {result ? <CopyResultButton value={result} /> : null}
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
