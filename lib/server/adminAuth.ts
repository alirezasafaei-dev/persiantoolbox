import type { User, UserRole } from './users';
import { getUserFromRequest } from './auth';

export function isAdminUser(user: Pick<User, 'email' | 'role'> | null | undefined): boolean {
  return user?.role === 'admin';
}

export function hasEditorAccess(user: Pick<User, 'email' | 'role'> | null | undefined): boolean {
  return user?.role === 'admin' || user?.role === 'editor';
}

const ROLE_HIERARCHY: Record<UserRole, number> = {
  admin: 3,
  editor: 2,
  user: 1,
};

export function hasRole(
  user: Pick<User, 'role'> | null | undefined,
  requiredRole: UserRole,
): boolean {
  if (!user?.role) {
    return false;
  }
  const userLevel = ROLE_HIERARCHY[user.role] ?? 0;
  const requiredLevel = ROLE_HIERARCHY[requiredRole] ?? 0;
  return userLevel >= requiredLevel;
}

export async function requireAdminFromRequest(
  request: Request,
): Promise<{ ok: true; user: User } | { ok: false; status: 401 | 403 }> {
  const user = await getUserFromRequest(request);
  if (!user) {
    return { ok: false, status: 401 };
  }
  if (!isAdminUser(user)) {
    return { ok: false, status: 403 };
  }
  return { ok: true, user };
}
