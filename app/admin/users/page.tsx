'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Card from '@/shared/ui/Card';
import SearchInput from '@/shared/ui/SearchInput';
import Tag from '@/shared/ui/Tag';
import Avatar from '@/shared/ui/Avatar';
import LoadingSpinner from '@/shared/ui/LoadingSpinner';
import Button from '@/shared/ui/Button';
import Modal from '@/shared/ui/Modal';
import Pagination from '@/shared/ui/Pagination';
import StatCard from '@/shared/ui/StatCard';

type User = {
  id: string;
  email: string;
  createdAt: string;
  role: string;
  banned: boolean | null;
  subscription: string;
  subscriptionStatus: string;
  usageCount: number;
  lastActive: string;
};

type UserDetail = {
  user: {
    id: string;
    email: string;
    createdAt: string;
    role: string;
    banned: boolean | null;
  };
  subscription: { plan: string; status: string; expires: string } | null;
  payments: { count: number; totalPaid: number } | null;
  usage: { count: number; tools: string[] } | null;
  sessions: number | null;
  recentHistory: Array<{ tool: string; inputSummary: string; createdAt: string }> | null;
};

type UserStats = { total: number; active: number | null; banned: number | null; premium: number };

type UsersResponse = {
  users: User[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats?: UserStats;
  bannedAvailable?: boolean;
};

const ROLE_LABELS: Record<string, string> = {
  admin: 'مدیر',
  editor: 'ویرایشگر',
  user: 'کاربر',
};

const ROLE_VARIANTS: Record<string, 'danger' | 'warning' | 'default'> = {
  admin: 'danger',
  editor: 'warning',
  user: 'default',
};

const SUB_LABELS: Record<string, string> = {
  free: 'رایگان',
  basic: 'پایه',
  pro: 'حرفه‌ای',
  premium: 'حرفه‌ای',
  trial: 'آزمایشی',
};

function banLabel(banned: boolean | null): string {
  if (banned === null) {
    return 'نامشخص';
  }
  return banned ? 'دارای علامت مسدودی' : 'بدون علامت مسدودی';
}

function downloadCSV(users: User[]) {
  const header = 'ایمیل,تاریخ عضویت,نقش,علامت مسدودی,اشتراک,تعداد استفاده';
  const rows = users.map(
    (u) =>
      `${u.email},${u.createdAt},${ROLE_LABELS[u.role] ?? u.role},${banLabel(u.banned)},${SUB_LABELS[u.subscription] ?? u.subscription},${u.usageCount}`,
  );
  const csv = `\uFEFF${[header, ...rows].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [bannedFilter, setBannedFilter] = useState('');
  const [bannedAvailable, setBannedAvailable] = useState<boolean | null>(null);

  const [selectedUser, setSelectedUser] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef<AbortController | null>(null);
  const [updatingUser, setUpdatingUser] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState(false);

  const [globalStats, setGlobalStats] = useState<UserStats | null>(null);

  useEffect(() => () => detailRequest.current?.abort(), []);

  useEffect(() => {
    if (search === debouncedSearch) {
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const fetchUsers = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setLoadError(false);
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) {
          params.set('search', debouncedSearch);
        }
        if (roleFilter) {
          params.set('role', roleFilter);
        }
        if (subFilter) {
          params.set('subscription', subFilter);
        }
        if (bannedFilter) {
          params.set('banned', bannedFilter);
        }
        params.set('page', String(page));
        params.set('limit', '50');

        const res = await fetch(`/api/admin/users?${params.toString()}`, { signal });
        if (!res.ok) {
          throw new Error('Users unavailable');
        }
        const data: UsersResponse = await res.json();
        if (!Array.isArray(data.users) || !Number.isSafeInteger(data.total) || data.total < 0) {
          throw new Error('Invalid users payload');
        }
        if (!signal.aborted) {
          setUsers(data.users);
          setTotal(data.total);
        }
      } catch {
        if (!signal.aborted) {
          setUsers([]);
          setLoadError(true);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [debouncedSearch, roleFilter, subFilter, bannedFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchUsers(controller.signal);
    return () => controller.abort();
  }, [fetchUsers, retry]);

  useEffect(() => {
    const controller = new AbortController();
    const fetchGlobalStats = async () => {
      try {
        const res = await fetch('/api/admin/users?limit=1', { signal: controller.signal });
        if (!res.ok) {
          throw new Error('User statistics unavailable');
        }
        const data: UsersResponse = await res.json();
        if (!controller.signal.aborted) {
          setGlobalStats(data.stats ?? null);
          setBannedAvailable(data.bannedAvailable ?? null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setGlobalStats(null);
        }
      }
    };
    void fetchGlobalStats();
    return () => controller.abort();
  }, [retry]);

  const openDetail = async (userId: string) => {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedUser(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error('User details unavailable');
      }
      const data: UserDetail = await res.json();
      if (!controller.signal.aborted) {
        setSelectedUser(data);
      }
    } catch {
      if (!controller.signal.aborted) {
        setSelectedUser(null);
      }
    } finally {
      if (!controller.signal.aborted) {
        detailRequest.current = null;
        setDetailLoading(false);
      }
    }
  };

  const updateUser = async (id: string, changes: { role?: string; banned?: boolean }) => {
    setUpdateError(false);
    setUpdatingUser(id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      });
      if (!response.ok || (await response.json()).ok !== true) {
        throw new Error('User update was not confirmed');
      }
      setSelectedUser((previous) =>
        previous?.user.id === id
          ? { ...previous, user: { ...previous.user, ...changes } }
          : previous,
      );
      setRetry((previous) => previous + 1);
    } catch {
      setUpdateError(true);
    } finally {
      setUpdatingUser(null);
    }
  };

  const toggleBan = (user: User) => {
    const banned = user.banned === false;
    const action = banned ? 'ثبت علامت مسدودی' : 'حذف علامت مسدودی';
    // eslint-disable-next-line no-alert
    if (window.confirm(`آیا از ${action} این کاربر اطمینان دارید؟`)) {
      void updateUser(user.id, { banned });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-(--text-primary)">مدیریت کاربران</h1>
        {updateError ? (
          <p role="alert" className="mt-1 text-sm text-danger">
            تغییر کاربر تأیید نشد.
          </p>
        ) : null}
        {!loading && !loadError ? (
          <p className="mt-1 text-sm text-(--text-muted)">{total} نتیجه</p>
        ) : null}
        {bannedAvailable === true ? (
          <p className="mt-1 text-sm text-(--text-muted)">
            علامت مسدودی فقط در پنل ثبت می‌شود و دسترسی حساب را تغییر نمی‌دهد.
          </p>
        ) : null}
        {bannedAvailable === false ? (
          <p className="mt-1 text-sm text-(--text-muted)">
            وضعیت مسدودی در منبع دادهٔ فعلی در دسترس نیست.
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard title="کل کاربران" value={globalStats?.total ?? '—'} icon="👥" />
        <StatCard title="بدون علامت مسدودی" value={globalStats?.active ?? '—'} icon="✅" />
        <StatCard title="دارای علامت مسدودی" value={globalStats?.banned ?? '—'} icon="🚫" />
        <StatCard title="اشتراک پولی فعال" value={globalStats?.premium ?? '—'} icon="⭐" />
      </div>
      {!loading && !loadError && total > 0 ? (
        <p className="text-xs text-(--text-muted)">
          صفحه {page + 1} از {Math.ceil(total / 50)}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="جستجوی ایمیل..."
          className="max-w-sm flex-1"
        />
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-md border border-(--border-medium) bg-(--surface-1) px-3 py-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
          aria-label="فیلتر نقش کاربر"
        >
          <option value="">همه نقش‌ها</option>
          <option value="admin">مدیر</option>
          <option value="editor">ویرایشگر</option>
          <option value="user">کاربر</option>
        </select>
        <select
          value={subFilter}
          onChange={(e) => {
            setSubFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-md border border-(--border-medium) bg-(--surface-1) px-3 py-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
          aria-label="فیلتر نوع اشتراک"
        >
          <option value="">همه اشتراک‌ها</option>
          <option value="free">رایگان</option>
          <option value="basic">پایه</option>
          <option value="trial">آزمایشی</option>
          <option value="pro">حرفه‌ای</option>
        </select>
        <select
          value={bannedFilter}
          onChange={(e) => {
            setBannedFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-md border border-(--border-medium) bg-(--surface-1) px-3 py-2 text-sm text-(--text-primary) focus:border-primary focus:outline-hidden"
          disabled={bannedAvailable !== true}
          aria-label="فیلتر وضعیت مسدودی"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="false">بدون علامت مسدودی</option>
          <option value="true">دارای علامت مسدودی</option>
        </select>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => downloadCSV(users)}
          disabled={loading || loadError || users.length === 0}
        >
          خروجی CSV
        </Button>
      </div>

      <Card className="p-4">
        {(() => {
          if (loading) {
            return (
              <div className="flex items-center justify-center py-20">
                <LoadingSpinner size="lg" />
              </div>
            );
          }
          if (loadError) {
            return (
              <div role="alert" className="space-y-3 py-8 text-center">
                <p>فهرست کاربران در دسترس نیست. این خطا به معنی صفر بودن تعداد کاربران نیست.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setGlobalStats(null);
                    setRetry((n) => n + 1);
                  }}
                >
                  تلاش دوباره
                </Button>
              </div>
            );
          }
          if (users.length === 0) {
            return <div className="py-8 text-center text-(--text-muted)">کاربری یافت نشد</div>;
          }
          return (
            <div className="space-y-2">
              {users.map((user) => (
                <div
                  key={user.id}
                  className={`flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    user.banned
                      ? 'border-danger/30 bg-danger/5'
                      : 'border-(--border-light) bg-(--surface-1)'
                  }`}
                >
                  <button
                    type="button"
                    className="flex flex-1 items-center gap-3 text-start"
                    onClick={() => openDetail(user.id)}
                  >
                    <Avatar name={user.email} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-(--text-primary)">
                        {user.email}
                      </p>
                      <p className="text-xs text-(--text-muted)">
                        عضویت: {user.createdAt} · {user.usageCount} استفاده
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <Tag variant={ROLE_VARIANTS[user.role] ?? 'default'}>
                      {ROLE_LABELS[user.role] ?? user.role}
                    </Tag>
                    <Tag variant={user.subscription === 'free' ? 'default' : 'success'}>
                      {SUB_LABELS[user.subscription] ?? user.subscription}
                    </Tag>
                    <select
                      aria-label="تغییر نقش کاربر"
                      value={user.role}
                      disabled={updatingUser !== null}
                      onChange={(event) => void updateUser(user.id, { role: event.target.value })}
                      className="rounded border border-(--border-light) bg-(--surface-1) px-2 py-1 text-sm"
                    >
                      {Object.entries(ROLE_LABELS).map(([role, label]) => (
                        <option key={role} value={role}>
                          {label}
                        </option>
                      ))}
                    </select>
                    {bannedAvailable === true && user.banned !== null ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updatingUser !== null}
                        onClick={() => toggleBan(user)}
                      >
                        {user.banned ? 'حذف علامت مسدودی' : 'ثبت علامت مسدودی'}
                      </Button>
                    ) : null}
                    {user.banned ? <Tag variant="danger">دارای علامت مسدودی</Tag> : null}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </Card>

      {!loading && !loadError && total > 0 ? (
        <Pagination current={page} total={total} pageSize={50} onChange={setPage} />
      ) : null}

      <Modal
        isOpen={detailOpen}
        onClose={() => {
          detailRequest.current?.abort();
          detailRequest.current = null;
          setDetailOpen(false);
          setSelectedUser(null);
        }}
        title="جزئیات کاربر"
        maxWidth="max-w-2xl"
      >
        {(() => {
          if (detailLoading) {
            return (
              <div className="flex items-center justify-center py-10">
                <LoadingSpinner size="lg" />
              </div>
            );
          }
          if (selectedUser) {
            return (
              <div className="space-y-5">
                <div className="flex items-center gap-4">
                  <Avatar name={selectedUser.user.email} size="lg" />
                  <div>
                    <p className="text-lg font-bold text-(--text-primary)">
                      {selectedUser.user.email}
                    </p>
                    <p className="text-sm text-(--text-muted)">
                      عضویت: {selectedUser.user.createdAt}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <Tag variant={ROLE_VARIANTS[selectedUser.user.role] ?? 'default'}>
                        {ROLE_LABELS[selectedUser.user.role] ?? selectedUser.user.role}
                      </Tag>
                      {selectedUser.user.banned === null ? (
                        <Tag variant="default">وضعیت مسدودی نامشخص</Tag>
                      ) : selectedUser.user.banned ? (
                        <Tag variant="danger">دارای علامت مسدودی</Tag>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-md bg-(--surface-2) p-3 text-center">
                    <p className="text-2xl font-black text-(--text-primary)">
                      {selectedUser.usage?.count ?? 'ناموجود'}
                    </p>
                    <p className="text-xs text-(--text-muted)">تعداد استفاده</p>
                  </div>
                  <div className="rounded-md bg-(--surface-2) p-3 text-center">
                    <p className="text-2xl font-black text-(--text-primary)">
                      {selectedUser.sessions ?? 'ناموجود'}
                    </p>
                    <p className="text-xs text-(--text-muted)">نشست‌ها</p>
                  </div>
                  <div className="rounded-md bg-(--surface-2) p-3 text-center">
                    <p className="text-2xl font-black text-(--text-primary)">
                      {selectedUser.payments?.count ?? 'ناموجود'}
                    </p>
                    <p className="text-xs text-(--text-muted)">پرداخت‌ها</p>
                  </div>
                  <div className="rounded-md bg-(--surface-2) p-3 text-center">
                    <p className="text-2xl font-black text-(--text-primary)">
                      {selectedUser.usage?.tools.length ?? 'ناموجود'}
                    </p>
                    <p className="text-xs text-(--text-muted)">ابزارهای استفاده شده</p>
                  </div>
                </div>

                {selectedUser.subscription === null ? (
                  <p className="text-sm text-(--text-muted)">اطلاعات اشتراک در دسترس نیست.</p>
                ) : selectedUser.subscription.plan ? (
                  <div className="rounded-md border border-(--border-light) p-4">
                    <h3 className="mb-2 text-sm font-bold text-(--text-primary)">اشتراک</h3>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-(--text-muted)">طرح:</span>
                      <span className="text-(--text-primary)">
                        {SUB_LABELS[selectedUser.subscription.plan] ??
                          selectedUser.subscription.plan}
                      </span>
                      <span className="text-(--text-muted)">وضعیت:</span>
                      <span className="text-(--text-primary)">
                        {selectedUser.subscription.status}
                      </span>
                      {selectedUser.subscription.expires ? (
                        <>
                          <span className="text-(--text-muted)">انقضا:</span>
                          <span className="text-(--text-primary)">
                            {selectedUser.subscription.expires}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {selectedUser.usage && selectedUser.usage.tools.length > 0 ? (
                  <div className="rounded-md border border-(--border-light) p-4">
                    <h3 className="mb-2 text-sm font-bold text-(--text-primary)">
                      ابزارهای استفاده شده
                    </h3>
                    <div className="flex flex-wrap gap-1">
                      {selectedUser.usage.tools.map((tool) => (
                        <Tag key={tool} size="sm">
                          {tool}
                        </Tag>
                      ))}
                    </div>
                  </div>
                ) : null}

                {selectedUser.recentHistory === null ? (
                  <p className="text-sm text-(--text-muted)">سابقهٔ فعالیت در دسترس نیست.</p>
                ) : selectedUser.recentHistory.length > 0 ? (
                  <div className="rounded-md border border-(--border-light) p-4">
                    <h3 className="mb-2 text-sm font-bold text-(--text-primary)">
                      آخرین فعالیت‌ها
                    </h3>
                    <div className="space-y-2">
                      {selectedUser.recentHistory.map((entry, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs">
                          <span className="text-(--text-primary)">{entry.tool}</span>
                          <span className="truncate max-w-[200px] text-(--text-muted)">
                            {entry.inputSummary}
                          </span>
                          <span className="text-(--text-muted)">{entry.createdAt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          }
          return (
            <div className="py-8 text-center text-(--text-muted)">خطا در بارگذاری اطلاعات</div>
          );
        })()}
      </Modal>
    </div>
  );
}
