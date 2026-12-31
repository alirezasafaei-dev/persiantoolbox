'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { writeClipboardText } from '@/shared/utils/clipboard';
import Button from './Button';
import { useToast } from './toast-context';

export default function CopyResultButton({
  value,
  label = 'کپی',
}: {
  value: string;
  label?: string;
}) {
  const { showToast } = useToast();
  const [pending, setPending] = useState(false);
  const revision = useRef(0);
  useLayoutEffect(
    () => () => {
      revision.current++;
    },
    [value],
  );

  async function copy() {
    if (!value || pending) {
      return;
    }
    const current = revision.current;
    setPending(true);
    try {
      await writeClipboardText(value);
      if (revision.current === current) {
        showToast('کپی شد', 'success');
      }
    } catch {
      if (revision.current === current) {
        showToast('کپی انجام نشد', 'error');
      }
    } finally {
      setPending(false);
    }
  }
  return (
    <Button type="button" size="sm" variant="secondary" onClick={copy} disabled={pending || !value}>
      {label}
    </Button>
  );
}
