import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMarketData } from '@/shared/hooks/useMarketData';

afterEach(() => vi.unstubAllGlobals());

it('requests a market snapshot only after an explicit refresh', async () => {
  const snapshot = { freshness: 'cached' };
  const fetch = vi.fn(async () => Response.json({ ok: true, data: snapshot }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useMarketData);
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.loading).toBe(false);
  await act(() => result.current.refresh());
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(result.current.data).toEqual(snapshot);
});

it('reports offline state without requesting market data', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    const { result } = renderHook(useMarketData);
    await act(() => result.current.refresh());
    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.error).toContain('اینترنت');
    expect(result.current.data).toBeNull();
  } finally {
    online.mockRestore();
  }
});
