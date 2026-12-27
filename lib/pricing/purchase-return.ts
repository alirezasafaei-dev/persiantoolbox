import { purchasePath, readPurchaseContext, type PurchaseContext } from './purchase';

// Email links can open another tab. Keep only a short-lived, allowlisted
// navigation hint on this browser. It never authorizes or starts a payment.
type Purpose = 'verify' | 'reset';
const storageKey = (purpose: Purpose) => `pt.purchase-return.${purpose}`;
const lifetime = 30 * 60 * 1000;

export function rememberReturn(purpose: Purpose, context: PurchaseContext) {
  try {
    const key = storageKey(purpose);
    const path = purchasePath('/account', context);
    if (path === '/account') {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify({ query: path.split('?')[1], at: Date.now() }));
    }
  } catch {
    // The original tab still has its link when browser storage is disabled.
  }
}

export function readReturn(purpose: Purpose): PurchaseContext {
  const key = storageKey(purpose);
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    const age = Date.now() - value?.at;
    if (
      typeof value?.query === 'string' &&
      Number.isSafeInteger(value.at) &&
      age >= 0 &&
      age < lifetime
    ) {
      return readPurchaseContext(new URLSearchParams(value.query));
    }
    localStorage.removeItem(key);
  } catch {
    /* Optional, never required for email verification. */
  }
  return {};
}
