import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, PATCH } from '@/app/api/admin/users/[id]/route';

const { readSessionUser, query } = vi.hoisted(() => ({
  readSessionUser: vi.fn(),
  query: vi.fn(),
}));

vi.mock('@/lib/server/auth', () => ({ getUserFromRequest: readSessionUser }));
vi.mock('@/lib/server/db', () => ({ query }));
vi.mock('@/lib/server/request-observability', () => ({ logApiEvent: vi.fn() }));

const origin = 'https://tools.example.test';
const sessionUser = (role: 'user' | 'editor' | 'admin') => ({
  id: 'synthetic-session-user',
  email: 'session@example.test',
  role,
});

function update(requestOrigin?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (requestOrigin) {
    headers['Origin'] = requestOrigin;
  }
  return PATCH(
    new Request(`${origin}/api/admin/users/target`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ role: 'editor' }),
    }),
    { params: Promise.resolve({ id: 'target' }) },
  );
}

describe('admin user update request boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ADMIN_EMAIL_ALLOWLIST', '');
    vi.stubEnv('DATABASE_URL', '');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('rejects a request without a valid session before reaching the database', async () => {
    readSessionUser.mockResolvedValue(null);
    expect((await update(origin)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['user', 'editor'] as const)(
    'rejects the %s role before any database update',
    async (role) => {
      readSessionUser.mockResolvedValue(sessionUser(role));
      expect((await update(origin)).status).toBe(403);
      expect(query).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 'https://external.example.test'])(
    'rejects origin %s before reading the session or reaching the database',
    async (requestOrigin) => {
      readSessionUser.mockResolvedValue(sessionUser('admin'));
      expect((await update(requestOrigin)).status).toBe(403);
      expect(readSessionUser).not.toHaveBeenCalled();
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('allows the same-origin admin control when the database confirms the update', async () => {
    readSessionUser.mockResolvedValue(sessionUser('admin'));
    query.mockResolvedValue({ rows: [{ id: 'target' }] });
    expect((await update(origin)).status).toBe(200);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe('admin user detail availability', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ADMIN_EMAIL_ALLOWLIST', '');
    readSessionUser.mockResolvedValue(sessionUser('admin'));
    query.mockResolvedValue({ rows: [] });
    query.mockResolvedValueOnce({ rows: [{ id: 'target', email: 'target@example.test' }] });
  });

  afterEach(() => vi.unstubAllEnvs());

  function readDetails() {
    return GET(new Request(`${origin}/api/admin/users/target`), {
      params: Promise.resolve({ id: 'target' }),
    });
  }

  it('distinguishes unavailable data from an empty successful result', async () => {
    query.mockRejectedValue(new Error('synthetic read failure'));
    const response = await readDetails();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { id: 'target' },
      subscription: null,
      payments: null,
      usage: null,
      sessions: null,
      recentHistory: null,
    });
  });

  it('preserves verified empty results as zero', async () => {
    const response = await readDetails();
    expect(await response.json()).toMatchObject({
      subscription: { plan: '' },
      payments: { count: 0, totalPaid: 0 },
      usage: { count: 0, tools: [] },
      sessions: 0,
      recentHistory: [],
    });
  });
});
