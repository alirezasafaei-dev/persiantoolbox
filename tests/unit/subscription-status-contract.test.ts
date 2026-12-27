import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import { describe, expect, it } from 'vitest';
import { normalizeSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';

describe('Subscription status contract', () => {
  it('normalizes active API response with planId', () => {
    const status = normalizeSubscriptionStatus({
      subscription: {
        id: 'pack-3',
        planId: 'pack-3',
        active: true,
        expiresAt: '2026-07-29T00:00:00.000Z',
      },
      usage: { isPremium: true },
    });

    expect(status).toEqual({
      isPremium: true,
      planId: 'pack-3',
      expiresAt: '2026-07-29T00:00:00.000Z',
    });
  });

  it('supports legacy response shape that only has id', () => {
    const status = normalizeSubscriptionStatus({
      subscription: {
        id: 'basic',
        expiresAt: 4102444800000,
      },
    });

    expect(status).toEqual({
      isPremium: true,
      planId: 'basic',
      expiresAt: '4102444800000',
    });
  });

  it('does not treat expired legacy subscriptions as premium', () => {
    const status = normalizeSubscriptionStatus({
      subscription: {
        id: 'basic',
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
    });

    expect(status).toEqual({
      isPremium: false,
      planId: 'basic',
      expiresAt: '2020-01-01T00:00:00.000Z',
    });
  });

  it('keeps logged-out or free users in free state', () => {
    const status = normalizeSubscriptionStatus({
      subscription: null,
      usage: { isPremium: false },
    });

    expect(status).toEqual({
      isPremium: false,
      planId: null,
      expiresAt: null,
    });
  });
});

it('refreshes entitlement without reloading the document after a separate checkout tab returns', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ subscription: null }))
    .mockResolvedValueOnce(Response.json({ subscription: { active: true, planId: 'pack-3' } }));
  vi.stubGlobal('fetch', fetch);
  try {
    const { result } = renderHook(() => useSubscriptionStatus());
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(result.current.isPremium).toBe(false);
    act(() => {
      window.dispatchEvent(new Event('pt:purchase-return'));
    });
    await waitFor(() => expect(result.current.planId).toBe('pack-3'));
    expect(result.current.isPremium).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
