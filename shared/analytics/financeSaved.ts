import { payrollBasis } from '@/features/salary/labour-estimates';
const tools = [
  'loan',
  'salary',
  'interest',
  'currency-converter',
  'inflation-calculator',
  'investment-calculator',
  'tax-calculator',
  'bank-rate-comparator',
  'living-cost',
  'insurance-calculator',
  'bonus-calculator',
  'severance-calculator',
  'leave-calculator',
  'real-purchasing-power',
  'overtime-calculator',
  'rent-vs-buy',
  'loan-vs-investment',
  'retirement-calculator',
] as const;
export type FinanceToolId = (typeof tools)[number];

export type SavedFinanceCalculation = {
  id: string;
  tool: FinanceToolId;
  title: string;
  summary: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  createdAt: number;
};

const STORAGE_KEY = 'persiantoolbox.finance.saved.v1';
const MAX_ITEMS = 50;
const UPDATE_EVENT = 'finance-saved-updated';

function validScope(scope: unknown): scope is string {
  return typeof scope === 'string' && (scope === 'guest' || /^[a-f0-9]{64}$/.test(scope));
}

function storageKey(scope: string) {
  if (scope === 'legacy') {
    return STORAGE_KEY;
  }
  if (!validScope(scope)) {
    throw new Error('Invalid browser storage scope');
  }
  return `${STORAGE_KEY}:${scope}`;
}

// Empty tool pages work offline. Inspect only key names, never a different
// account's stored notes, before deciding whether an identity check is needed.
export function hasScopedFinanceRecords() {
  const prefix = `${STORAGE_KEY}:`;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix) && validScope(key.slice(prefix.length))) {
      return true;
    }
  }
  return false;
}

// Never include form fields or calculated amounts in this read. A failed
// identity check must not expose guest data or the previous browser profile.
export async function financeScope(): Promise<string> {
  const response = await fetch('/api/auth/me?include=browser-storage', {
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  const result = response.ok ? await response.json() : null;
  if (result?.ok !== true || !validScope(result.scope)) {
    throw new Error('Unknown browser scope');
  }
  return result.scope;
}

function readStore(scope: string): SavedFinanceCalculation[] {
  const raw = localStorage.getItem(storageKey(scope));
  if (raw === null) {
    return [];
  }
  const parsed: unknown = JSON.parse(raw);
  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        tools.includes(item.tool) &&
        typeof item.title === 'string' &&
        typeof item.summary === 'string' &&
        Number.isSafeInteger(item.createdAt) &&
        Number.isFinite(new Date(item.createdAt).getTime()),
    ) ||
    new Set(parsed.map((item) => item.id)).size !== parsed.length
  ) {
    throw new Error('Cannot safely read browser records');
  }
  return parsed;
}

function writeStore(scope: string, items: SavedFinanceCalculation[]) {
  const key = storageKey(scope);
  if (items.length === 0) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, JSON.stringify(items));
  }
  window.dispatchEvent(new Event(UPDATE_EVENT));
}

export async function saveFinanceCalculation(
  calc: Omit<SavedFinanceCalculation, 'id' | 'createdAt'>,
) {
  const scope = await financeScope();
  const records = readStore(scope);
  if (records.length >= MAX_ITEMS) {
    throw new Error('Browser storage limit');
  }
  const entry = { ...calc, id: crypto.randomUUID(), createdAt: Date.now() };
  writeStore(scope, [entry, ...records]);
  return entry;
}

export function getSavedFinanceCalculations(tool: FinanceToolId | undefined, scope: string) {
  const records = readStore(scope);
  const visible = tool ? records.filter((item) => item.tool === tool) : records;
  return visible.map(
    (item): SavedFinanceCalculation =>
      [
        'insurance-calculator',
        'bonus-calculator',
        'leave-calculator',
        'severance-calculator',
      ].includes(item.tool) && item.output?.['basis'] !== payrollBasis
        ? {
            id: item.id,
            tool: item.tool,
            title: item.title,
            createdAt: item.createdAt,
            ...(item.input ? { input: item.input } : {}),
            summary: 'روش این محاسبه قدیمی است. برای محاسبه مجدد، اطلاعات را در ابزار وارد کنید.',
          }
        : item,
  );
}

export function deleteSavedFinanceCalculation(
  id: string,
  scope: string,
  tool: FinanceToolId | undefined,
) {
  const records = readStore(scope);
  const remaining = records.filter(
    (item) => item.id !== id || (tool !== undefined && tool !== item.tool),
  );
  if (remaining.length !== records.length) {
    writeStore(scope, remaining);
  }
}

export function clearSavedFinanceCalculations(tool: FinanceToolId | undefined, scope: string) {
  const remaining = readStore(scope).filter((item) => tool !== undefined && item.tool !== tool);
  writeStore(scope, remaining);
}

export function onFinanceSavedUpdate(callback: () => void) {
  const updated = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(STORAGE_KEY)) {
      callback();
    }
  };
  window.addEventListener(UPDATE_EVENT, callback);
  window.addEventListener('storage', updated);
  return () => {
    window.removeEventListener(UPDATE_EVENT, callback);
    window.removeEventListener('storage', updated);
  };
}

function csvCell(value: string) {
  const safe =
    /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function exportSavedCalculations(
  format: 'json' | 'csv',
  tool: FinanceToolId | undefined,
  scope: string,
) {
  const items = getSavedFinanceCalculations(tool, scope);
  if (items.length === 0) {
    return;
  }

  if (format === 'json') {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'persiantoolbox-scenarios.json');
    return;
  }

  const headers = ['عنوان', 'ابزار', 'خلاصه', 'تاریخ'];
  const rows = items.map((item) => [
    item.title,
    item.tool,
    item.summary,
    new Date(item.createdAt).toLocaleString('fa-IR'),
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, 'persiantoolbox-scenarios.csv');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
