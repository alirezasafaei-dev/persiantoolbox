'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';

type Session = { id: string; createdAt: number; expiresAt: number; current: boolean };
const format = (value: number) => new Date(value).toLocaleString('fa-IR');

export default function SessionsSection() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    setError('');
    try {
      const response = await fetch('/api/auth/sessions', { cache: 'no-store' });
      const data = (await response.json()) as { ok?: boolean; sessions?: Session[] };
      if (!response.ok || !data.ok || !Array.isArray(data.sessions)) {
        throw new Error();
      }
      setSessions(data.sessions);
    } catch {
      setError('دریافت نشست‌ها انجام نشد.');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function revoke(id?: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/auth/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : { others: true }),
      });
      const data = (await response.json()) as { ok?: boolean; revoked?: number };
      if (!response.ok || !data.ok) {
        throw new Error();
      }
      setMessage(
        data.revoked ? 'نشست‌های انتخاب‌شده بسته شدند.' : 'نشست فعالی برای خروج باقی نمانده است.',
      );
      await load();
    } catch {
      setError('خروج از نشست انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
      <h3 className="text-lg font-bold text-(--text-primary)">نشست‌های فعال</h3>
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-success">
          {message}
        </p>
      ) : null}
      {!sessions && !error && <p role="status">در حال دریافت نشست‌ها...</p>}
      {sessions?.map((session) => (
        <div
          key={session.id}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) pb-3"
        >
          <div className="text-sm">
            <p>{session.current ? 'نشست فعلی' : 'نشست دیگر'}</p>
            <p>ورود {format(session.createdAt)}</p>
            <p>انقضا {format(session.expiresAt)}</p>
          </div>
          {!session.current && (
            <Button disabled={busy} onClick={() => void revoke(session.id)}>
              خروج
            </Button>
          )}
        </div>
      ))}
      {sessions?.some((session) => !session.current) ? (
        <Button disabled={busy} onClick={() => void revoke()}>
          خروج از تمام نشست‌های دیگر
        </Button>
      ) : null}
      <button
        className="block py-2 text-primary underline"
        type="button"
        disabled={busy}
        onClick={() => void load()}
      >
        به‌روزرسانی
      </button>
    </section>
  );
}
