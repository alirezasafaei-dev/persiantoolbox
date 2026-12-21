'use client';

import { useSyncExternalStore } from 'react';
import { tehranToday } from '@/features/date-tools/days-until';

function subscribe(onChange: () => void) {
  // Wake on minute boundaries so a foreground tab rolls over at Tehran midnight.
  let timer: number;
  function schedule() {
    timer = window.setTimeout(refresh, 60_000 - (Date.now() % 60_000));
  }
  function refresh() {
    window.clearTimeout(timer);
    schedule();
    onChange();
  }
  schedule();
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener('pageshow', refresh);
  };
}

export function useTehranToday() {
  return useSyncExternalStore<string | null>(subscribe, tehranToday, () => null);
}
