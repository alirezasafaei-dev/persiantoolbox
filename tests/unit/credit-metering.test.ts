import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/server/db', () => ({
  query: vi.fn(),
  withTransaction: vi.fn((fn) => fn(vi.fn())),
}));

vi.mock('@/lib/subscriptions/subscription-manager', () => ({
  getActiveSubscription: vi.fn(),
}));

import { query, withTransaction } from '@/lib/server/db';
import { getTehranCreditPeriods } from '@/lib/server/tehran-credit-period';
import { getActiveSubscription } from '@/lib/subscriptions/subscription-manager';
import {
  cancelReservation,
  checkCredits,
  getCreditBalance,
  getOrCreateBalance,
} from '@/lib/server/credit-metering';

const mockQuery = vi.mocked(query);
const mockGetActiveSubscription = vi.mocked(getActiveSubscription);
let retryResponse: { rows: Record<string, unknown>[]; rowCount: number };

function mockSubscription(planId: string) {
  return {
    id: 'sub_1',
    userId: 'user-1',
    planId,
    status: 'active' as const,
    startDate: new Date(Date.now() - 3_600_000).toISOString(),
    endDate: new Date(Date.now() + 86_400_000).toISOString(),
    autoRenew: true,
  };
}

function mockBalance(
  overrides: Partial<{
    monthly_used: number;
    monthly_limit: number;
    daily_used: number;
    daily_limit: number;
    plan_id: string;
  }> = {},
) {
  return {
    user_id: 'user-1',
    plan_id: 'basic',
    monthly_used: 0,
    monthly_limit: 10,
    daily_used: 0,
    daily_limit: 3,
    monthly_reset_at: getTehranCreditPeriods(Date.now()).monthStart,
    daily_reset_at: getTehranCreditPeriods(Date.now()).dayStart,
    ...overrides,
  };
}

describe('Credit Metering', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    retryResponse = { rows: [], rowCount: 0 };
    vi.mocked(withTransaction).mockImplementation(async (callback) =>
      callback((async (sql: string, params?: unknown[]) => {
        if (sql.includes('FROM users')) return { rows: [{ id: 'user-1' }], rowCount: 1 };
        if (sql.includes('FROM subscriptions')) {
          const subscription = await mockGetActiveSubscription('user-1');
          return subscription
            ? {
                rows: [
                  {
                    id: subscription.id,
                    plan_id: subscription.planId,
                    started_at: Date.parse(subscription.startDate),
                    expires_at: Date.parse(subscription.endDate),
                  },
                ],
                rowCount: 1,
              }
            : { rows: [], rowCount: 0 };
        }
        if (sql.includes("status = 'confirmed'")) return retryResponse;
        if (sql.includes('AS used FROM export_transactions'))
          return { rows: [{ used: '0' }], rowCount: 1 };
        if (sql.includes('WITH stale AS')) return Promise.resolve({ rows: [], rowCount: 0 });
        return mockQuery(sql, params);
      }) as typeof query),
    );
  });

  describe('checkCredits', () => {
    it('denies when no active subscription', async () => {
      mockGetActiveSubscription.mockResolvedValue(undefined);
      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(false);
      expect(result.error).toContain('اشتراک فعال نیست');
    });

    it('allows when credits available and under daily limit', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValue({ rows: [mockBalance()], rowCount: 1 } as never);

      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(true);
      expect(result.creditsRemaining).toBe(9);
    });

    it('denies when daily limit exceeded', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValueOnce({
        rows: [mockBalance({ daily_used: 3, daily_limit: 3 })],
        rowCount: 1,
      } as never);

      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(false);
      expect(result.error).toContain('سقف خروجی روزانه');
    });

    it('denies when monthly limit exceeded', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValueOnce({
        rows: [mockBalance({ monthly_used: 10, monthly_limit: 10 })],
        rowCount: 1,
      } as never);

      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(false);
      expect(result.error).toContain('اعتبار خروجی ماهانه');
    });

    it('denies legal product when remaining credits are insufficient', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValueOnce({
        rows: [mockBalance({ monthly_used: 9, monthly_limit: 10 })],
        rowCount: 1,
      } as never);

      const result = await checkCredits('user-1', 'lease-agreement');
      expect(result.allowed).toBe(false);
      expect(result.error).toContain('۲ اعتبار');
    });

    it('allows legal product when enough credits remain', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValueOnce({
        rows: [mockBalance({ monthly_used: 8, monthly_limit: 10 })],
        rowCount: 1,
      } as never);

      const result = await checkCredits('user-1', 'lease-agreement');
      expect(result.allowed).toBe(true);
      expect(result.creditsRemaining).toBe(0);
    });

    it('allows retry within 30 min window', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      retryResponse = {
        rows: [
          {
            id: 'tx-1',
            user_id: 'user-1',
            product: 'business',
            credit_cost: 1,
            status: 'confirmed',
            effective_at: Date.now() - 60000,
            created_at: Date.now() - 60000,
          },
        ],
        rowCount: 1,
      };
      mockQuery.mockResolvedValueOnce({ rows: [mockBalance()], rowCount: 1 } as never);

      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(true);
      expect(result.retryToken).toBe('tx-1');
    });
  });

  describe('getCreditBalance', () => {
    it('returns zero for free user', async () => {
      mockGetActiveSubscription.mockResolvedValue(undefined);
      const result = await getCreditBalance('user-1');
      expect(result.planId).toBe('free');
      expect(result.monthlyLimit).toBe(0);
    });

    it('returns plan limits for subscriber', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValue({
        rows: [mockBalance({ monthly_used: 3 })],
        rowCount: 1,
      } as never);

      const result = await getCreditBalance('user-1');
      expect(result.planId).toBe('basic');
      expect(result.monthlyUsed).toBe(3);
      expect(result.monthlyLimit).toBe(10);
    });
  });

  describe('signup gift reconciliation and refunds', () => {
    it('allows one-credit products but rejects two-credit products on the gift', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('trial'));
      mockQuery.mockResolvedValue({
        rows: [mockBalance({ plan_id: 'trial', monthly_limit: 1, daily_limit: 1 })],
        rowCount: 1,
      } as never);

      await expect(checkCredits('user-1', 'business')).resolves.toMatchObject({ allowed: true });
      await expect(checkCredits('user-1', 'lease-agreement')).resolves.toMatchObject({
        allowed: false,
      });
    });

    it('makes every purchased pack-3 credit available after a consumed gift', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          mockBalance({
            plan_id: 'trial',
            monthly_used: 1,
            monthly_limit: 1,
            daily_used: 1,
            daily_limit: 1,
          }),
        ],
        rowCount: 1,
      } as never);

      const balance = await getOrCreateBalance('user-1', 'pack-3');
      expect(balance.monthly_used).toBe(0);
      expect(balance.monthly_limit).toBe(3);
      expect(balance.daily_used).toBe(1);
    });

    it('refunds the exact reserved credit_cost while decrementing one daily export', async () => {
      const txQuery = vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'tx-1',
              user_id: 'user-1',
              status: 'reserved',
              credit_cost: 2,
              created_at: Date.now(),
            },
          ],
          rowCount: 1,
        })
        .mockResolvedValue({ rows: [], rowCount: 1 });
      const { withTransaction } = await import('@/lib/server/db');
      vi.mocked(withTransaction).mockImplementationOnce(async (callback) => callback(txQuery));

      await cancelReservation('tx-1');

      expect(txQuery).toHaveBeenCalledWith(expect.stringContaining('monthly_used - $1'), [
        2,
        expect.any(Number),
        'user-1',
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        false,
      ]);
      expect(txQuery.mock.calls[2]?.[0]).toContain('monthly_reset_at >= $4');
      expect(txQuery.mock.calls[2]?.[0]).toContain('daily_used - 1');
    });
  });

  describe('Privacy', () => {
    it('export_transactions never stores document content', async () => {
      mockGetActiveSubscription.mockResolvedValue(mockSubscription('basic'));
      mockQuery.mockResolvedValueOnce({ rows: [mockBalance()], rowCount: 1 } as never);

      const result = await checkCredits('user-1', 'business');
      expect(result.allowed).toBe(true);
      const insertCalls = mockQuery.mock.calls.map((call) => call[0]);
      for (const sql of insertCalls) {
        if (typeof sql === 'string') {
          expect(sql).not.toContain('INSERT INTO export_transactions');
        }
      }
    });
  });
});
