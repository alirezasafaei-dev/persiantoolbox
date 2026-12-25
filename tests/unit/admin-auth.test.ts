import { afterEach, describe, expect, it } from 'vitest';
import { requireAdminFromRequest, isAdminUser, hasEditorAccess } from '@/lib/server/adminAuth';
import { getUserFromRequest } from '@/lib/server/auth';
import { vi } from 'vitest';

vi.mock('@/lib/server/auth', () => ({
  getUserFromRequest: vi.fn(),
}));

const mockGetUserFromRequest = vi.mocked(getUserFromRequest);

const ORIGINAL_ALLOWLIST = process.env['ADMIN_EMAIL_ALLOWLIST'];

afterEach(() => {
  if (typeof ORIGINAL_ALLOWLIST === 'string') {
    process.env['ADMIN_EMAIL_ALLOWLIST'] = ORIGINAL_ALLOWLIST;
    return;
  }
  delete process.env['ADMIN_EMAIL_ALLOWLIST'];
});

describe('admin auth explicit role', () => {
  it('never promotes a mutable email to a privileged role', () => {
    process.env['ADMIN_EMAIL_ALLOWLIST'] = ' Admin@example.com ,owner@example.com ';
    for (const role of ['user', 'editor'] as const) {
      expect(isAdminUser({ email: 'admin@example.com', role })).toBe(false);
    }
    expect(isAdminUser({ email: 'owner@example.com' })).toBe(false);
    expect(hasEditorAccess({ email: 'owner@example.com', role: 'user' })).toBe(false);
    expect(hasEditorAccess({ email: 'anything@example.com', role: 'editor' })).toBe(true);
    expect(isAdminUser({ email: 'changed@example.com', role: 'admin' })).toBe(true);
    expect(isAdminUser(null)).toBe(false);
  });

  it('requireAdminFromRequest returns 401 when unauthenticated', async () => {
    mockGetUserFromRequest.mockResolvedValueOnce(null);
    const request = new Request('http://localhost/admin');
    const result = await requireAdminFromRequest(request);
    expect(result).toEqual({ ok: false, status: 401 });
  });

  it('requireAdminFromRequest returns 403 for non-admin user', async () => {
    process.env['ADMIN_EMAIL_ALLOWLIST'] = 'admin@example.com';
    mockGetUserFromRequest.mockResolvedValueOnce({
      id: 'u1',
      email: 'admin@example.com',
      role: 'user',
      passwordHash: 'x',
      createdAt: Date.now(),
    });
    const request = new Request('http://localhost/admin');
    const result = await requireAdminFromRequest(request);
    expect(result).toEqual({ ok: false, status: 403 });
  });

  it('requireAdminFromRequest returns user for admin', async () => {
    process.env['ADMIN_EMAIL_ALLOWLIST'] = 'admin@example.com';
    mockGetUserFromRequest.mockResolvedValueOnce({
      id: 'u1',
      email: 'other@example.com',
      role: 'admin',
      passwordHash: 'x',
      createdAt: Date.now(),
    });
    const request = new Request('http://localhost/admin');
    const result = await requireAdminFromRequest(request);
    expect(result.ok).toBe(true);
  });
});
