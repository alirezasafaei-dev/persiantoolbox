'use client';
import { useState } from 'react';
import { Button } from '@/components/ui';
import Input from '@/shared/ui/Input';

export default function PhoneOtpSection({
  attach = false,
  onComplete,
}: {
  attach?: boolean;
  onComplete: () => void;
}) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setSuccess(false);
    setMessage('');
    const purpose = attach ? 'attach' : 'login';
    const verifying = Boolean(challengeId);
    try {
      const response = await fetch(
        verifying ? '/api/auth/phone/verify' : '/api/auth/phone/request',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            verifying ? { purpose, challengeId, code } : { purpose, phone, password },
          ),
        },
      );
      const result = (await response.json()) as {
        ok?: boolean;
        challengeId?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok || !result.ok) {
        setMessage(result.error ?? 'درخواست انجام نشد.');
        return;
      }
      setSuccess(true);
      setMessage(result.message ?? 'کد تأیید شد.');
      if (verifying) {
        onComplete();
      } else if (result.challengeId) {
        setChallengeId(result.challengeId);
        setPassword('');
      }
    } catch {
      setMessage('ارتباط با سرور برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="space-y-4 rounded-lg border border-(--border-light) bg-(--surface-1) p-5"
      dir="rtl"
    >
      <h3 className="text-lg font-bold text-(--text-primary)">
        {attach ? 'اتصال یا تغییر شماره موبایل' : 'ورود پیامکی'}
      </h3>
      {!attach && (
        <p className="text-sm text-(--text-secondary)">
          با شماره‌ای که قبلاً به حساب متصل کرده‌اید وارد شوید.
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        {!challengeId ? (
          <>
            <Input
              label="شماره موبایل"
              type="tel"
              dir="ltr"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            {attach ? (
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
            ) : null}
          </>
        ) : (
          <Input
            label="کد شش رقمی"
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={6}
          />
        )}
        <Button type="submit" isLoading={loading} disabled={loading}>
          {challengeId ? 'تأیید کد' : 'درخواست کد'}
        </Button>
        {challengeId ? (
          <button
            className="ms-4 py-2 text-sm text-primary underline"
            type="button"
            disabled={loading}
            onClick={() => {
              setChallengeId('');
              setCode('');
              setMessage('');
            }}
          >
            درخواست دوباره
          </button>
        ) : null}
      </form>
      {message ? (
        <p role={success ? 'status' : 'alert'} className={success ? 'text-success' : 'text-danger'}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
