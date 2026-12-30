import { vi, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearSavedFinanceCalculations,
  getSavedFinanceCalculations,
  saveFinanceCalculation,
} from '@/shared/analytics/financeSaved';

describe('finance saved calculations', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, scope: 'guest' })),
    );
    clearSavedFinanceCalculations(undefined, 'guest');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  it('saves and reads finance calculations from local storage', async () => {
    await saveFinanceCalculation({
      tool: 'loan',
      title: 'وام سناریو ۱',
      summary: 'قسط: ۱,۰۰۰,۰۰۰ تومان',
    });

    const items = getSavedFinanceCalculations(undefined, 'guest');
    expect(items.length).toBe(1);
    expect(items[0]?.tool).toBe('loan');
    expect(items[0]?.title).toContain('وام');
  });
});
