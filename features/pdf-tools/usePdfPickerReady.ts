'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

// Keep the server-rendered picker disabled until React can receive its change event.
export function usePdfPickerReady() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
