import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import {
  clearSavedFinanceCalculations,
  deleteSavedFinanceCalculation,
  getSavedFinanceCalculations,
  saveFinanceCalculation,
  exportSavedCalculations,
} from '@/shared/analytics/financeSaved';

const ownerA = 'a'.repeat(64),
  ownerB = 'b'.repeat(64);
const sample = { tool: 'loan' as const, title: 'ثبت وام', summary: 'مبلغ ساختگی' };
const legacy = 'persiantoolbox.finance.saved.v1';
let owner = ownerA;
const readScope = vi.fn(async () => Response.json({ ok: true, scope: owner }));
beforeEach(() => {
  localStorage.clear();
  owner = ownerA;
  readScope.mockClear();
  vi.stubGlobal('fetch', readScope);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('private browser scenarios', () => {
  it('keeps guest and two accounts separate, never uploads records or silently assigns legacy data', async () => {
    const old = JSON.stringify([
      { ...sample, id: 'previous', title: 'نمونهٔ قدیمی', createdAt: 1700000000000 },
    ]);
    localStorage.setItem(legacy, old);
    const fresh = await saveFinanceCalculation(sample);
    expect(getSavedFinanceCalculations(undefined, ownerA)).toEqual([fresh]);
    expect(getSavedFinanceCalculations(undefined, ownerB)).toEqual([]);
    expect(getSavedFinanceCalculations(undefined, 'guest')).toEqual([]);
    expect(getSavedFinanceCalculations(undefined, 'legacy').map((x) => x.id)).toEqual(['previous']);
    owner = ownerB;
    const second = await saveFinanceCalculation({ ...sample, title: 'دوم' });
    owner = 'guest';
    const guest = await saveFinanceCalculation({ ...sample, title: 'مهمان' });
    expect(getSavedFinanceCalculations(undefined, 'guest')).toEqual([guest]);
    expect(getSavedFinanceCalculations(undefined, ownerB)).toEqual([second]);
    expect(getSavedFinanceCalculations(undefined, ownerA)).toEqual([fresh]);
    expect(localStorage.getItem(legacy)).toBe(old);
    expect(readScope).toHaveBeenCalledTimes(3);
    for (const args of readScope.mock.calls as unknown as [string, RequestInit][]) {
      expect(args[0]).toBe('/api/auth/me?include=browser-storage');
      expect(args[1]).toMatchObject({
        cache: 'no-store',
        credentials: 'same-origin',
        referrerPolicy: 'no-referrer',
      });
      expect(args[1].method ?? 'GET').toBe('GET');
      expect(args[1].body).toBeUndefined();
    }
  });

  it('fails closed on unavailable, invalid or unexpected scope without writing as guest', async () => {
    for (const response of [
      new Response(null, { status: 503 }),
      Response.json({ ok: true, scope: 'legacy' }),
      Response.json({ ok: true, scope: 'unverified' }),
      Response.json({ scope: ownerA }),
    ]) {
      readScope.mockResolvedValueOnce(response);
      await expect(saveFinanceCalculation(sample)).rejects.toThrow();
    }
    expect(localStorage.length).toBe(0);
  });

  it('signals storage failure and never overwrites an unreadable or unknown record', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    await expect(saveFinanceCalculation(sample)).rejects.toThrow();
    expect(localStorage.length).toBe(0);
    spy.mockRestore();
    await saveFinanceCalculation(sample);
    const key = localStorage.key(0);
    if (!key) throw new Error('Expected browser storage');
    for (const raw of ['{', '[null]', '{}', '[{"tool":"unknown"}]']) {
      localStorage.setItem(key, raw);
      await expect(saveFinanceCalculation(sample)).rejects.toThrow();
      expect(localStorage.getItem(key)).toBe(raw);
    }
  });

  it('does not silently evict the oldest calculation', async () => {
    await saveFinanceCalculation(sample);
    const key = localStorage.key(0);
    if (!key) throw new Error('Expected browser storage');
    const records = JSON.stringify(
      Array.from({ length: 50 }, (_, i) => ({
        ...sample,
        id: `loan${i}`,
        createdAt: 1700000000000 + i,
      })),
    );
    localStorage.setItem(key, records);
    await expect(saveFinanceCalculation(sample)).rejects.toThrow();
    expect(localStorage.getItem(key)).toBe(records);
  });

  it('preserves deposits and other owners when clearing only the displayed loans', async () => {
    const other = await saveFinanceCalculation({ ...sample, tool: 'interest' });
    const loan = await saveFinanceCalculation(sample);
    owner = ownerB;
    const second = await saveFinanceCalculation(sample);
    deleteSavedFinanceCalculation(loan.id, ownerB, 'loan');
    expect(getSavedFinanceCalculations('loan', ownerA)).toEqual([loan]);
    expect(getSavedFinanceCalculations('loan', ownerB)).toEqual([second]);
    clearSavedFinanceCalculations('loan', ownerA);
    expect(getSavedFinanceCalculations(undefined, ownerA)).toEqual([other]);
    expect(getSavedFinanceCalculations(undefined, ownerB)).toEqual([second]);
  });

  it('exports only the displayed filter and properly escapes local spreadsheet text', async () => {
    await saveFinanceCalculation({ ...sample, tool: 'interest', summary: 'other tool' });
    const loan = await saveFinanceCalculation({ ...sample, title: 'وام "الف"', summary: '=1+1' });
    const files: Blob[] = [];
    const create = vi.fn((file: Blob) => {
      files.push(file);
      return 'blob:local';
    });
    class DownloadURL extends URL {
      static override createObjectURL = create;
      static override revokeObjectURL = vi.fn();
    }
    vi.stubGlobal('URL', DownloadURL);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    exportSavedCalculations('json', 'loan', ownerA);
    exportSavedCalculations('csv', 'loan', ownerA);
    const text = (file: Blob) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(file);
      });
    expect(files).toHaveLength(2);
    const [jsonFile, csvFile] = files;
    if (!jsonFile || !csvFile) throw new Error('Missing export');
    expect(JSON.parse(await text(jsonFile))).toEqual([loan]);
    const csv = await text(csvFile);
    expect(csv).not.toContain('other tool');
    expect(csv).toContain('"وام ""الف"""');
    expect(csv).toContain('"\'=1+1"');
  });
});
