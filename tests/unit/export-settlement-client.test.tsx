import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastContext } from '@/shared/ui/toast-context';
import { useExportToken } from '@/shared/hooks/useExportToken';

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const showToast = vi.fn();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => useExportToken(), {
    wrapper: ({ children }) => (
      <ToastContext.Provider value={{ showToast }}>{children}</ToastContext.Provider>
    ),
  });
  return { fetch, showToast, result };
}

it('retries an uncertain confirmation once with the same hold and never initiates a new debit', async () => {
  const { fetch, showToast, result } = setup();
  fetch
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  await act(async () => {
    expect(await result.current.confirmExport('hold')).toBe(true);
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [, init] of fetch.mock.calls) {
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ action: 'confirm', reservationId: 'hold' });
  }
  expect(showToast).not.toHaveBeenCalled();
});

it.each(['confirmExport', 'cancelReservation'] as const)(
  'reports an unsettled %s without a false success',
  async (action) => {
    const { fetch, showToast, result } = setup();
    fetch.mockResolvedValueOnce(Response.json({ ok: false }, { status: 409 }));
    await act(async () => {
      expect(await result.current[action]('hold')).toBe(false);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('اعتبار'), 'error');
    expect(result.current.error).toContain('اعتبار');
  },
);

it('does not report an export permit for an incomplete success payload', async () => {
  const { fetch, result } = setup();
  fetch.mockResolvedValueOnce(Response.json({ ok: true, creditsRemaining: 1 }));
  await act(async () => {
    expect(await result.current.requestToken('business')).toBeNull();
  });
  expect(result.current.error).toBeTruthy();
});

it('allows a verified retry without a new hold', async () => {
  const { fetch, result } = setup();
  fetch.mockResolvedValueOnce(
    Response.json({ ok: true, token: 'fixture', retry: true, creditsRemaining: 0 }),
  );
  await act(async () => {
    expect(await result.current.requestToken('business')).toEqual({
      token: 'fixture',
      reservationId: null,
    });
  });
  expect(result.current.retry).toBe(true);
});
