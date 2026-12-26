'use client';
import { useState } from 'react';
import { Button } from '@/components/ui';
import Input from '@/shared/ui/Input';

export default function EmailIdentitySection({ currentEmail }: { currentEmail: string }) {
  const [email, setEmail] = useState(currentEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setSuccess(false);
    try {
      const response = await fetch('/api/auth/update-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, currentPassword: password }),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string; error?: string };
      const ok = response.ok && result.ok === true;
      setSuccess(ok);
      setMessage(
        ok ? (result.message ?? 'درخواست ثبت شد.') : (result.error ?? 'درخواست انجام نشد.'),
      );
      if (ok) {
        setPassword('');
      }
    } catch {
      setMessage('ارتباط با سرور برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-(--border-light) bg-(--surface-1) p-5">
      <h3 className="text-lg font-bold text-(--text-primary)">تأیید یا تغییر ایمیل</h3>
      <p className="text-sm text-(--text-secondary)">
        ایمیل فعلی تا تأیید مالکیت ایمیل واردشده تغییر نمی‌کند.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <Input
          label="ایمیل"
          type="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={254}
        />
        <Input
          label="رمز عبور فعلی"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          maxLength={256}
        />
        <Button type="submit" isLoading={loading} disabled={loading}>
          درخواست تأیید ایمیل
        </Button>
      </form>
      {message ? (
        <p role={success ? 'status' : 'alert'} className={success ? 'text-success' : 'text-danger'}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
