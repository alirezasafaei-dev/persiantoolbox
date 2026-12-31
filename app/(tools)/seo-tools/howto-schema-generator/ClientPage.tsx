'use client';

import { Field, SchemaResult, SeoTool, secondary, useAnalysis } from '../SeoTool';
import { buildHowToJsonLd } from '@/lib/seo-schema';

export default function HowToSchemaGenerator() {
  const { input, change, result, field, actions } = useAnalysis(
    { title: '', description: '', steps: ['', ''] },
    ({ title, description, steps }) => buildHowToJsonLd(title, description, steps),
  );
  const setSteps = (steps: string[]) => change({ ...input, steps });
  return (
    <SeoTool
      title="مولد HowTo Schema"
      description="عنوان و حداقل دو مرحله را به ترتیب انجام کار بنویسید. اگر ردیفی اضافه است آن را حذف کنید."
      actions={actions}
      submit="تولید JSON-LD"
      output={result ? <SchemaResult data={result} /> : null}
    >
      <Field
        {...field('title')}
        label="عنوان راهنما"
        value={input.title}
        onEdit={(title) => change({ ...input, title })}
      />
      <Field
        {...field('description')}
        label="توضیح مختصر"
        value={input.description}
        rows={2}
        hint="اختیاری"
        onEdit={(description) => change({ ...input, description })}
      />
      {input.steps.map((step, i) => (
        <div key={i} className="grid min-w-0 items-end gap-2 sm:grid-cols-[1fr_auto]">
          <Field
            {...field(`step-${i}`)}
            label={`مرحله ${i + 1}`}
            value={step}
            onEdit={(v) => setSteps(input.steps.map((s, n) => (n === i ? v : s)))}
          />
          {input.steps.length > 2 && (
            <button
              type="button"
              className={secondary}
              onClick={() => setSteps(input.steps.filter((_, n) => n !== i))}
            >
              حذف مرحله {i + 1}
            </button>
          )}
        </div>
      ))}
      <button type="button" className={secondary} onClick={() => setSteps([...input.steps, ''])}>
        + گام جدید
      </button>
    </SeoTool>
  );
}
