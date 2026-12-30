'use client';
import { useEffect, useId, useRef } from 'react';
import Button from '@/shared/ui/Button';

type Props = {
  question: string;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function FinanceRemoval({ question, label, onCancel, onConfirm }: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const prompt = useId();
  useEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== cancel.current) {
      previous.current = active;
    }
    cancel.current?.focus();
  }, []);
  const dismiss = () => {
    onCancel();
    previous.current?.focus();
  };
  return (
    <div
      role="group"
      aria-labelledby={prompt}
      className="space-y-3 rounded-md border border-(--border-light) p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <p id={prompt}>{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button ref={cancel} variant="secondary" className="scroll-my-32" onClick={dismiss}>
          انصراف
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {label}
        </Button>
      </div>
    </div>
  );
}
