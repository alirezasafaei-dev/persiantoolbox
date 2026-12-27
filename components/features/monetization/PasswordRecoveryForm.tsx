'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button, Card } from '@/components/ui';
import Input from '@/shared/ui/Input';
import { purchasePath, readPurchaseContext, type PurchaseContext } from '@/lib/pricing/purchase';
import { readReturn, rememberReturn } from '@/lib/pricing/purchase-return';
import { validatePassword } from './account-utils';

export default function PasswordRecoveryForm({
  reset = false,
  verify = false,
}: {
  reset?: boolean;
  verify?: boolean;
}) {
  const [context, setContext] = useState<PurchaseContext>({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [token, setToken] = useState('');
  const linkVersion = useRef(0);
  const [ready, setReady] = useState(!reset && !verify);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!reset && !verify) {
      setContext(readPurchaseContext(new URLSearchParams(location.search)));
      return;
    }
    function readLink() {
      const params = new URLSearchParams(location.hash.slice(1));
      // Strict Mode can mount the effect twice after the original fragment is gone.
      // Ignore ordinary in-page anchor navigation as well.
      if (linkVersion.current > 0 && !params.has('token')) {
        return;
      }
      linkVersion.current += 1;
      const values = params.getAll('token');
      setContext(readReturn(verify ? 'verify' : 'reset'));
      history.replaceState(null, '', location.pathname);
      setToken(values.length === 1 ? (values[0] ?? '') : '');
      setPassword('');
      setConfirm('');
      setMessage('');
      setSuccess(false);
      setLoading(false);
      setReady(true);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, [reset, verify]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading || !ready) {
      return;
    }
    const submittedVersion = linkVersion.current;
    setMessage('');
    if (reset) {
      const validation = validatePassword(password);
      if (validation !== null || password !== confirm) {
        setMessage(validation ?? 'رمز عبور و تکرار آن یکسان نیستند.');
        return;
      }
    }
    setLoading(true);
    try {
      const response = await fetch(
        verify
          ? '/api/auth/verify-email'
          : reset
            ? '/api/auth/reset-password'
            : '/api/auth/forgot-password',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reset || verify ? { password, token } : { email }),
        },
      );
      const result = (await response.json()) as { ok?: boolean; message?: string; error?: string };
      if (submittedVersion !== linkVersion.current) {
        return;
      }
      if (response.ok && result.ok) {
        if (verify || reset) {
          rememberReturn(verify ? 'verify' : 'reset', {});
        } else {
          rememberReturn('reset', context);
        }
        setSuccess(true);
        setMessage(result.message ?? 'درخواست انجام شد.');
        setPassword('');
        setConfirm('');
        setToken('');
      } else {
        setMessage(result.error ?? 'خطا در انجام درخواست.');
      }
    } catch {
      if (submittedVersion === linkVersion.current) {
        setMessage('ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
      }
    } finally {
      if (submittedVersion === linkVersion.current) {
        setLoading(false);
      }
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10" dir="rtl">
      <Card className="space-y-5 p-5 sm:p-8">
        <h1 className="text-xl font-bold text-(--text-primary)">
          {verify ? 'تأیید مالکیت ایمیل' : reset ? 'تعیین رمز عبور جدید' : 'بازیابی رمز عبور'}
        </h1>
        {ready && (reset || verify) && !/^[a-f0-9]{64}$/.test(token) && !success ? (
          <p role="alert" className="text-danger">
            {verify
              ? 'لینک تأیید ایمیل نامعتبر است. درخواست جدید ثبت کنید.'
              : 'لینک بازیابی نامعتبر است. درخواست جدید ثبت کنید.'}
          </p>
        ) : !success ? (
          <form onSubmit={submit} className="space-y-4">
            {verify ? (
              <Input
                label="رمز عبور حساب"
                type="password"
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                maxLength={256}
              />
            ) : reset ? (
              <>
                <Input
                  label="رمز عبور جدید"
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={256}
                />
                <Input
                  label="تکرار رمز عبور"
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  maxLength={256}
                />
              </>
            ) : (
              <Input
                label="ایمیل حساب"
                type="email"
                autoComplete="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
              />
            )}
            <Button type="submit" fullWidth disabled={!ready || loading} isLoading={loading}>
              {verify ? 'تأیید ایمیل' : reset ? 'تعیین رمز عبور' : 'درخواست لینک بازیابی'}
            </Button>
          </form>
        ) : null}
        {message ? (
          <p
            role={success ? 'status' : 'alert'}
            className={success ? 'text-success' : 'text-danger'}
          >
            {message}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-4 text-sm">
          {reset ? (
            <Link
              href={purchasePath('/forgot-password', context)}
              className="text-primary underline"
            >
              درخواست لینک جدید
            </Link>
          ) : null}
          <Link href={purchasePath('/account', context)} className="text-primary underline">
            بازگشت به ورود
          </Link>
        </div>
      </Card>
    </main>
  );
}
