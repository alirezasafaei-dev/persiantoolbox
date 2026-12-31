'use client';

import { useId, useState, type ReactNode } from 'react';
import { Card } from '@/components/ui';
import { SeoFieldError, serializeJsonLd } from '@/lib/seo-schema';
import { useToast } from '@/shared/ui/toast-context';
import { writeClipboardText } from '@/shared/utils/clipboard';

export const secondary =
  'min-h-11 rounded-lg border border-(--border-light) px-4 py-2 text-sm hover:bg-(--surface-2) focus-visible:ring-2 focus-visible:ring-primary';

type Attributes = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

// All mutations, including removing and adding a row, retire the previous result.
export function useAnalysis<Input, Result>(initial: Input, analyze: (input: Input) => Result) {
  const id = useId();
  const [input, setInput] = useState(initial);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<SeoFieldError | null>(null);
  const change = (value: Input) => {
    setInput(value);
    setError(null);
    setResult(null);
  };
  const run = () => {
    try {
      setResult(analyze(input));
      setError(null);
    } catch (e) {
      if (!(e instanceof SeoFieldError)) {
        throw e;
      }
      setResult(null);
      setError(e);
      document.getElementById(`${id}-${e.field}`)?.focus();
    }
  };
  const field = (name: string): Attributes => ({
    id: `${id}-${name}`,
    'aria-invalid': error?.field === name,
    'aria-describedby': error?.field === name ? `${id}-feedback` : undefined,
  });
  return {
    input,
    result,
    change,
    field,
    actions: {
      run,
      reset: () => change(initial),
      error: error?.message,
      feedbackId: `${id}-feedback`,
    },
  };
}

export function useTextAnalysis<T>(analyze: (text: string) => T) {
  return useAnalysis<string, T>('', analyze);
}

type FieldProps = {
  label: string;
  value: string;
  onEdit: (value: string) => void;
  hint?: string;
  rows?: number;
  dir?: 'ltr' | 'rtl' | 'auto';
  numeric?: boolean;
} & Attributes;
export function Field({
  label,
  value,
  onEdit,
  hint,
  rows,
  dir = 'auto',
  numeric,
  ...attributes
}: FieldProps) {
  const controls = {
    ...attributes,
    value,
    dir,
    placeholder: hint,
    'aria-label': label,
    autoComplete: 'off',
    className:
      'block min-h-11 w-full min-w-0 rounded-lg border border-(--border-light) bg-(--surface-1) px-3 py-2 text-base text-(--text-primary) focus-visible:ring-2 focus-visible:ring-primary aria-invalid:border-red-500',
  };
  return (
    <label className="block min-w-0 space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {rows ? (
        <textarea {...controls} rows={rows} onChange={(e) => onEdit(e.target.value)} />
      ) : (
        <input
          {...controls}
          inputMode={numeric ? 'numeric' : undefined}
          onChange={(e) => onEdit(e.target.value)}
        />
      )}
    </label>
  );
}

type Actions = {
  run: () => void;
  reset: () => void;
  feedbackId: string;
  error: string | undefined;
};
type ToolProps = {
  title: string;
  description: string;
  children: ReactNode;
  actions: Actions;
  submit: string;
  resetLabel?: string;
  output: ReactNode;
};
export function SeoTool({
  title,
  description,
  children,
  actions,
  submit,
  resetLabel = 'ریست',
  output,
}: ToolProps) {
  return (
    <div
      dir="rtl"
      className="mx-auto w-full min-w-0 max-w-3xl space-y-5 px-3 py-6 text-(--text-primary) [overflow-wrap:anywhere] sm:px-4"
    >
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="text-sm leading-7 text-(--text-muted)">{description}</p>
      </header>
      <Card className="min-w-0 space-y-4 p-4 sm:p-6">
        {children}
        {actions.error ? (
          <p
            role="alert"
            id={actions.feedbackId}
            className="text-sm font-medium leading-7 text-red-700 dark:text-red-300"
          >
            {actions.error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={actions.run}
            className="min-h-11 rounded-lg bg-primary px-5 py-2 font-semibold text-(--text-inverted) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {submit}
          </button>
          <button type="button" className={secondary} onClick={actions.reset}>
            {resetLabel}
          </button>
        </div>
      </Card>
      {output ? (
        <Card className="min-w-0 space-y-3 p-4 text-sm leading-7 sm:p-5">
          <section aria-label="نتیجه" className="min-w-0 space-y-3">
            {output}
          </section>
        </Card>
      ) : null}
    </div>
  );
}

export function CopyText({ text, label = 'کپی' }: { text: string; label?: string }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const copy = async () => {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await writeClipboardText(text);
      showToast('کپی شد', 'success');
    } catch {
      showToast('کپی انجام نشد. متن را انتخاب و دستی کپی کنید.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={secondary} disabled={busy} onClick={copy}>
      {label}
    </button>
  );
}

export function SchemaResult({ data }: { data: object }) {
  const text = serializeJsonLd(data);
  return (
    <>
      <pre
        dir="ltr"
        className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-(--surface-2) p-3 text-left text-sm [overflow-wrap:anywhere]"
      >
        {text}
      </pre>
      <CopyText text={text} label="کپی JSON-LD" />
    </>
  );
}
