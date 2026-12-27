'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

// WebKit can blur a button on pointer down without focusing it again on click.
// Establish the actual invoker before the dialog captures document.activeElement.
export function focusPurchaseTrigger({ currentTarget }: { currentTarget: HTMLButtonElement }) {
  currentTarget.focus({ preventScroll: true });
}

type Props = { label: string; onClose: () => void; children: ReactNode };

export default function PurchaseDialog({ label, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    // The top layer makes every sibling (including fixed support widgets) inert.
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.body.style.overflow = 'hidden';
    dialog.querySelector<HTMLElement>('[data-dismiss]')?.focus({ preventScroll: true });
    return () => {
      dialog.close?.();
      document.body.style.overflow = overflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-label={label}
      aria-modal="true"
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-xl border border-(--border-light) bg-(--surface-1) p-5 text-(--text-primary) shadow-strong backdrop:bg-black/60 sm:p-6"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key !== 'Tab') {
          return;
        }
        const targets = event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href]',
        );
        const first = targets[0],
          last = targets[targets.length - 1];
        if (!first || !last) {
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        ) {
          onClose();
        }
      }}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black">{label}</h2>
          <button
            type="button"
            onClick={onClose}
            data-dismiss
            className="min-h-11 rounded-lg px-3 text-sm text-primary underline focus-visible:outline-2"
          >
            بستن
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
