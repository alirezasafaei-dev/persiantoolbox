'use client';

import { useCallback, useState } from 'react';

export function useToolSearchQuery() {
  const [query, setQuery] = useState('');
  // The server-rendered field can already contain text by the time React attaches.
  // Read it once on attachment, without waiting for another keystroke.
  const inputRef = useCallback((input: HTMLInputElement | null) => {
    if (input?.value) {
      setQuery(input.value);
    }
  }, []);

  return { query, setQuery, inputRef };
}
