import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/admin/finance/route';

const { authorize, feature, query } = vi.hoisted(() => ({
  authorize: vi.fn(),
  feature: vi.fn(),
  query: vi.fn(),
}));
vi.mock('@/lib/server/adminAuth', () => ({ requireAdminFromRequest: authorize }));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: feature }));
vi.mock('@/lib/server/db', () => ({ query }));

const request = new Request('https://tools.example.test/api/admin/finance');
const emptyResult = {
  recorded_completed_with_ref: '0',
  completed_missing_irr: '0',
  recorded_subscription_fulfilled: '0',
  recorded_export_pack_fulfilled: '0',
  completed_missing_ref: '0',
  in_window_reconciliation: '0',
  known_completed_subtotal_irr: '0',
  completed_with_ref_gross_irr: '0',
  created_completed_missing_time: '0',
  created_reconciliation_missing_time: '0',
  created_completed_provider_unknown: '0',
};

describe('admin finance report', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T02:00:00Z'));
    feature.mockReturnValue(true);
    authorize.mockResolvedValue({ ok: true, user: { id: 'synthetic-admin' } });
  });

  afterEach(() => vi.restoreAllMocks());

  it('does not access the database while the existing monetization feature is disabled', async () => {
    feature.mockReturnValue(false);
    expect((await GET(request)).status).toBe(404);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([401, 403])('preserves access denial %s without querying the ledger', async (status) => {
    authorize.mockResolvedValue({ ok: false, status });
    expect((await GET(request)).status).toBe(status);
    expect(query).not.toHaveBeenCalled();
  });

  it('reports a real zero in the last 28 complete Tehran days and leaves settlement unknown', async () => {
    query.mockResolvedValue({ rows: [emptyResult] });
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toMatchObject({
      ok: true,
      data: {
        currency: 'IRR',
        basis: 'completed_at',
        coverageBasis: 'created_at',
        window: {
          timezone: 'Asia/Tehran',
          startInclusive: '2026-11-08',
          endExclusive: '2026-12-06',
        },
        result: emptyResult,
        settlement: { status: 'not-verified', amountIrr: null },
      },
    });
    expect(query.mock.calls[0]?.[1]).toEqual([
      Date.parse('2026-11-07T20:30:00Z'),
      Date.parse('2026-12-05T20:30:00Z'),
      Date.parse('2026-12-06T02:00:00Z'),
    ]);
  });

  it('preserves exact known IRR and a missing gross while recording subscription delivery separately', async () => {
    const knownSubtotal = '9007199254740993';
    query.mockResolvedValue({
      rows: [
        {
          ...emptyResult,
          recorded_completed_with_ref: '2',
          completed_missing_irr: '1',
          recorded_subscription_fulfilled: '1',
          recorded_export_pack_fulfilled: '1',
          known_completed_subtotal_irr: knownSubtotal,
          completed_with_ref_gross_irr: null,
          internal_ref: 'synthetic-do-not-serialize',
        },
      ],
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.result).toMatchObject({
      recorded_completed_with_ref: '2',
      recorded_subscription_fulfilled: '1',
      recorded_export_pack_fulfilled: '1',
      known_completed_subtotal_irr: knownSubtotal,
      completed_with_ref_gross_irr: null,
    });
    expect(JSON.stringify(body)).not.toContain('synthetic-do-not-serialize');
  });

  it('marks SQL failures and inconsistent aggregates unavailable', async () => {
    query
      .mockRejectedValueOnce(new Error('synthetic database failure'))
      .mockResolvedValueOnce({ rows: [{ ...emptyResult, recorded_subscription_fulfilled: '1' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            ...emptyResult,
            recorded_completed_with_ref: '1',
            recorded_subscription_fulfilled: '1',
            recorded_export_pack_fulfilled: '1',
            known_completed_subtotal_irr: '1000',
            completed_with_ref_gross_irr: '1000',
          },
        ],
      });
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await GET(request);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ ok: false, reason: 'FINANCE_UNAVAILABLE' });
    }
  });
});
