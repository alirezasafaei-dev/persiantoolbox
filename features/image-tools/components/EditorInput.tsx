'use client';
import { useRef } from 'react';
import { Button } from '@/components/ui';
import ClientReadyForm from '@/components/ui/ClientReadyForm';
import type { useImageEditor } from '../hooks/useImageEditor';
import { formatBytesFa } from '../utils/format';

type Props = {
  editor: Pick<ReturnType<typeof useImageEditor>, 'source' | 'select' | 'loading' | 'error'>;
  onReady?: (image: HTMLImageElement) => void;
};

export default function EditorInput({ editor, onReady }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const file = editor.source?.file;
  return (
    <ClientReadyForm className="space-y-3">
      <input
        ref={input}
        type="file"
        aria-label="انتخاب تصویر"
        accept="image/*"
        autoComplete="off"
        className="hidden"
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          void editor.select(selected, onReady);
        }}
      />
      <Button type="button" onClick={() => input.current?.click()} fullWidth>
        {file ? 'انتخاب تصویر جدید' : 'انتخاب تصویر'}
      </Button>
      {editor.loading ? <p role="status">در حال بررسی تصویر…</p> : null}
      {file ? (
        <p className="text-sm text-(--text-secondary) [overflow-wrap:anywhere]">
          <bdi>{file.name}</bdi> · {formatBytesFa(file.size)}
        </p>
      ) : null}
      {editor.error ? (
        <p role="alert" className="text-sm leading-7 text-(--text-primary)">
          {editor.error}
        </p>
      ) : null}
    </ClientReadyForm>
  );
}
