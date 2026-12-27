import { beforeEach, expect, it, vi } from 'vitest';
import { PATCH, POST } from '@/app/api/export/token/route';
const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  reserve: vi.fn(),
  sign: vi.fn(),
  cancel: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@/lib/server/credit-metering', () => ({
  checkCredits: mocks.check,
  reserveCredit: mocks.reserve,
  confirmExport: mocks.confirm,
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

it('reports pending work rather than asking to buy when the last credit is held by another tab', async () => {
  mocks.check.mockResolvedValue({ allowed: false, creditsRemaining: 0, inProgress: true });
  const response = await POST(request());
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    ok: false,
    code: 'EXPORT_IN_PROGRESS',
    error: expect.stringMatching(/در حال ساخت/),
    creditsRemaining: 0,
  });
  expect(mocks.sign).not.toHaveBeenCalled();
  expect(mocks.reserve).not.toHaveBeenCalled();
});

it('reports the actual balance when it cannot cover a two-credit document', async () => {
  mocks.check.mockResolvedValue({
    allowed: false,
    creditsRemaining: 1,
    error: 'دو اعتبار لازم است',
  });
  const response = await POST(
    new Request('https://persiantoolbox.ir/api/export/token', {
      method: 'POST',
      body: JSON.stringify({ product: 'lease-agreement' }),
    }),
  );
  expect(await response.json()).toMatchObject({ ok: false, creditsRemaining: 1 });
  expect(mocks.reserve).not.toHaveBeenCalled();
});

it('releases the exact reservation when a token cannot be issued', async () => {
  mocks.sign.mockImplementation(() => {
    throw new Error('fixture signing error');
  });
  mocks.cancel.mockResolvedValue(true);
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(mocks.cancel).toHaveBeenCalledWith('fixture-reservation', 'synthetic-owner');
  expect(await response.json()).toEqual({ ok: false, error: expect.any(String) });
});

it.each(['confirm', 'cancel'])(
  'returns a conflict if %s did not reach the requested state',
  async (action) => {
    const handler = action === 'confirm' ? mocks.confirm : mocks.cancel;
    const patch = () =>
      PATCH(
        new Request('https://persiantoolbox.ir/api/export/token', {
          method: 'PATCH',
          body: JSON.stringify({ action, reservationId: 'fixture-reservation' }),
        }),
      );
    handler.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const failed = await patch();
    expect(failed.status).toBe(409);
    expect(await failed.json()).toMatchObject({ ok: false });
    expect(handler).toHaveBeenCalledWith('fixture-reservation', 'synthetic-owner');
    expect(await (await patch()).json()).toEqual({ ok: true });
  },
);

it.each([
  null,
  { action: 'confirm', reservationId: [] },
  { action: 'confirm', reservationId: '  ' },
])('rejects invalid reservation input %j', async (body) => {
  const response = await PATCH(
    new Request('https://persiantoolbox.ir/api/export/token', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  );
  expect(response.status).toBe(400);
  expect(mocks.confirm).not.toHaveBeenCalled();
});

it('does not issue a second permit while another tab holds the same export', async () => {
  mocks.reserve.mockRejectedValue(
    Object.assign(new Error('Export already in progress'), { creditsRemaining: 2 }),
  );
  const result = await POST(request());
  expect(result.status).toBe(409);
  expect(await result.json()).toMatchObject({
    ok: false,
    code: 'EXPORT_IN_PROGRESS',
    creditsRemaining: 2,
  });
  expect(mocks.sign).not.toHaveBeenCalled();
  expect(mocks.cancel).not.toHaveBeenCalled();
});

it('does not cancel an already confirmed debit on a concurrent retry signing error', async () => {
  mocks.reserve.mockResolvedValue({ retry: true, creditsRemaining: 1 });
  mocks.sign.mockImplementation(() => {
    throw new Error('Fixture signing error');
  });
  expect((await POST(request())).status).toBe(503);
  expect(mocks.cancel).not.toHaveBeenCalled();
});
