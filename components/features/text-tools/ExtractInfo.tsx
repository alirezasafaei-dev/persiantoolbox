'use client';

import ClientReadyForm from '@/components/ui/ClientReadyForm';

import { useState, useMemo } from 'react';
import { Card } from '@/components/ui';

import { useToast } from '@/shared/ui/toast-context';
import { writeClipboardText } from '@/shared/utils/clipboard';
import { extractInfo } from '@/features/text-tools/extract-info';

const PAGE_SIZE = 20;

export default function ExtractInfoPage() {
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const result = useMemo(() => extractInfo(text), [text]);
  const numbers = result.numbers.slice(0, limit);
  const totalFound =
    result.emails.length + result.phones.length + result.urls.length + numbers.length;
  const copy = async (item: string) => {
    try {
      await writeClipboardText(item);
      showToast('کپی شد', 'success');
    } catch {
      showToast('کپی انجام نشد', 'error');
    }
  };

  const Section = ({ title, items, icon }: { title: string; items: string[]; icon: string }) => (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-(--text-primary)">
          {icon} {title}
        </h3>
        <span className="text-xs text-(--text-muted)">{items.length} مورد</span>
      </div>
      {items.length > 0 ? (
        <div className="space-y-1">
          {items.map((item) => (
            <div
              key={item}
              className="flex items-center justify-between rounded-md bg-(--bg-subtle) px-3 py-2 text-sm font-mono"
            >
              <span
                dir="ltr"
                className="min-w-0 text-(--text-primary) wrap-anywhere whitespace-pre-wrap"
              >
                {item}
              </span>
              <button
                type="button"
                onClick={() => copy(item)}
                className="text-xs text-primary hover:underline shrink-0 ms-2"
              >
                کپی
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-(--text-muted)">موردی یافت نشد</p>
      )}
    </Card>
  );

  return (
    <ClientReadyForm className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            استخراج اطلاعات از متن
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            ایمیل، شماره تلفن، URL و اعداد را به‌صورت خودکار از متن استخراج کنید.
          </p>
        </div>
      </section>

      <Card className="p-4 space-y-2">
        <label htmlFor="extract-input" className="text-sm font-semibold text-(--text-primary)">
          متن حاوی اطلاعات
        </label>
        <textarea
          id="extract-input"
          autoComplete="off"
          rows={8}
          value={text}
          onChange={(e) => {
            setLimit(PAGE_SIZE);
            setText(e.target.value);
          }}
          placeholder="متن خود را اینجا بنویسید یا paste کنید..."
          className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-(--text-primary) placeholder:text-(--text-muted) focus:border-primary focus:outline-hidden resize-y"
          aria-label="متن ورودی"
        />
        {text ? (
          <div role="status" className="text-xs text-(--text-muted)">
            {totalFound} مورد یافت شد
          </div>
        ) : null}
      </Card>

      {text ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Section title="ایمیل‌ها" items={result.emails} icon="📧" />
          <Section title="شماره تلفن‌ها" items={result.phones} icon="📱" />
          <Section title="لینک‌ها" items={result.urls} icon="🔗" />
          <Section title="اعداد" items={numbers} icon="🔢" />
          {numbers.length < result.numbers.length ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
            >
              نمایش اعداد بیشتر
            </button>
          ) : null}
        </div>
      ) : null}
    </ClientReadyForm>
  );
}
