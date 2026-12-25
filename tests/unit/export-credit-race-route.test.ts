import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/export/token/route';
const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  reserve: vi.fn(),
  sign: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock('@/lib/server/credit-metering', () => ({
  checkCredits: mocks.check,
  reserveCredit: mocks.reserve,
  confirmExport: vi.fn(),
  cancelReservation: mocks.cancel,
}));
vi.mock('@/lib/server/auth', () => ({
  getUserFromRequest: async () => ({ id: 'synthetic-owner' }),
}));
vi.mock('@/lib/features/availability', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/lib/server/csrf', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/server/rateLimit', () => ({
  makeRateLimitKey: () => 'fixture',
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock('@/lib/server/logger', () => ({ logger: { info: vi.fn() } }));
vi.mock('@/lib/server/export-token', () => ({
  createExportTokenPayload: () => ({ expiresAt: Date.now() + 60_000 }),
  signExportToken: mocks.sign,
}));
const request = () =>
  new Request('https://persiantoolbox.ir/api/export/token', {
    method: 'POST',
    body: JSON.stringify({ product: 'career' }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.check.mockResolvedValue({ allowed: true, creditsRemaining: 1 });
  mocks.reserve.mockResolvedValue({ reservationId: 'fixture-reservation', creditsRemaining: 0 });
  mocks.sign.mockReturnValue('fixture-signed-token');
});
it.each(['Monthly credit limit exceeded', 'Daily credit limit exceeded', 'No active subscription'])(
  'returns a normal denied response if another request wins after balance check: %s',
  async (reason) => {
    mocks.reserve.mockRejectedValue(new Error(reason));
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      creditsRemaining: 0,
      upgradeUrl: '/pricing',
    });
    expect(mocks.sign).not.toHaveBeenCalled();
  },
);
it('keeps token issuance and reservation identity unchanged on successful export', async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    token: 'fixture-signed-token',
    reservationId: 'fixture-reservation',
  });
  expect(mocks.cancel).not.toHaveBeenCalled();
});
