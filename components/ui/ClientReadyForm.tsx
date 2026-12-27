'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

// Server HTML is visible immediately, but input must not be lost before the
// form has hydrated and can receive React's change events.
export default function ClientReadyForm({
  children,
  className,
  restoring = false,
}: {
  children: ReactNode;
  className: string;
  restoring?: boolean;
}) {
  const ready = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot) && !restoring;

  return (
    <>
      {!ready ? (
        <p role="status" className="text-sm text-(--text-muted)">
          در حال آماده‌سازی ابزار…
        </p>
      ) : null}
      <fieldset
        disabled={!ready}
        aria-busy={!ready}
        className={`m-0 min-w-0 border-0 p-0 ${className}`}
      >
        {children}
      </fieldset>
    </>
  );
}
