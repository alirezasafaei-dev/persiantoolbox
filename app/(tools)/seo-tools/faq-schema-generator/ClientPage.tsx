'use client';

import { Field, SchemaResult, SeoTool, secondary, useAnalysis } from '../SeoTool';
import { buildFaqJsonLd } from '@/lib/seo-schema';

export default function FaqSchemaGenerator() {
  const { input, change, result, field, actions } = useAnalysis([{ q: '', a: '' }], buildFaqJsonLd);
  const edit = (index: number, key: 'q' | 'a', value: string) =>
    change(input.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  return (
    <SeoTool
      title="مولد FAQ Schema"
      description="برای هر سوال یک پاسخ کامل بنویسید. متن باید با سوال و جواب‌های قابل مشاهده در صفحهٔ شما یکسان باشد."
      actions={actions}
      submit="تولید JSON-LD"
      output={result ? <SchemaResult data={result} /> : null}
    >
      {input.map((row, i) => (
        <fieldset
          key={i}
          className="min-w-0 space-y-3 rounded-xl border border-(--border-light) p-3"
        >
          <Field
            {...field(`q-${i}`)}
            label={`سوال ${i + 1}`}
            value={row.q}
            onEdit={(v) => edit(i, 'q', v)}
          />
          <Field
            {...field(`a-${i}`)}
            rows={3}
            label={`پاسخ سوال ${i + 1}`}
            value={row.a}
            onEdit={(v) => edit(i, 'a', v)}
          />
          {input.length > 1 && (
            <button
              type="button"
              className={secondary}
              onClick={() => change(input.filter((_, index) => i !== index))}
            >
              حذف سوال {i + 1}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className={secondary}
        onClick={() => change([...input, { q: '', a: '' }])}
      >
        + افزودن سوال
      </button>
    </SeoTool>
  );
}
