'use client';

import { useState, useCallback, useContext } from 'react';
import { ToastContext } from '@/shared/ui/toast-context';
import type { ExportProduct } from '@/lib/export-products';

type ExportTokenResult = {
  token: string | null;
  expiresAt: string | null;
  error: string | null;
  loading: boolean;
  creditsRemaining: number | null;
  reservationId: string | null;
  retry: boolean;
};

export function useExportToken() {
  const toast = useContext(ToastContext);
  const [state, setState] = useState<ExportTokenResult>({
    token: null,
    expiresAt: null,
    error: null,
    loading: false,
    creditsRemaining: null,
    reservationId: null,
    retry: false,
  });

  const requestToken = useCallback(
    async (product: ExportProduct) => {
      setState({
        token: null,
        expiresAt: null,
        error: null,
        loading: true,
        creditsRemaining: null,
        reservationId: null,
        retry: false,
      });

      try {
        const res = await fetch('/api/export/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ product }),
        });

        const data = await res.json();

        const hasReservation =
          typeof data?.reservationId === 'string' && data.reservationId.trim().length > 0;
        if (
          !res.ok ||
          data?.ok !== true ||
          typeof data.token !== 'string' ||
          !data.token.trim() ||
          (data.retry === true
            ? data.reservationId !== undefined && data.reservationId !== null
            : !hasReservation)
        ) {
          const message =
            typeof data?.error === 'string' && data.error
              ? data.error
              : 'مجوز معتبر برای خروجی دریافت نشد.';
          toast?.showToast(message, 'error');
          setState({
            token: null,
            expiresAt: null,
            error: message,
            loading: false,
            creditsRemaining: data?.creditsRemaining ?? null,
            reservationId: null,
            retry: false,
          });
          return null;
        }

        setState({
          token: data.token,
          expiresAt: data.expiresAt,
          error: null,
          loading: false,
          creditsRemaining: data.creditsRemaining ?? null,
          reservationId: data.reservationId ?? null,
          retry: data.retry ?? false,
        });
        return { token: data.token, reservationId: data.reservationId ?? null };
      } catch {
        setState({
          token: null,
          expiresAt: null,
          error: 'خطا در اتصال به سرور.',
          loading: false,
          creditsRemaining: null,
          reservationId: null,
          retry: false,
        });
        return null;
      }
    },
    [toast],
  );

  const settle = useCallback(
    async (reservationId: string, action: 'confirm' | 'cancel') => {
      // Only the same idempotent settlement can be retried after a lost response.
      // Never start a second reservation or cancel an already delivered file here.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch('/api/export/token', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ reservationId, action }),
            signal: AbortSignal.timeout(8000),
          });
          if (response.status >= 500) {
            continue;
          }
          if (!response.ok || (await response.json())?.ok !== true) {
            break;
          }
          setState((prev) =>
            prev.reservationId === reservationId
              ? {
                  ...prev,
                  reservationId: null,
                  token: null,
                  expiresAt: null,
                  error: null,
                  creditsRemaining: action === 'cancel' ? null : prev.creditsRemaining,
                }
              : prev,
          );
          return true;
        } catch {
          // A dropped connection does not tell us whether the server committed.
        }
      }
      const error =
        action === 'confirm'
          ? 'ثبت مصرف اعتبار تأیید نشد. پیش از تلاش دوباره، مانده اعتبار را در حساب بررسی کنید.'
          : 'آزادسازی اعتبار تأیید نشد. مانده اعتبار را در حساب بررسی کنید.';
      setState((prev) => ({ ...prev, error, creditsRemaining: null }));
      toast?.showToast(error, 'error');
      return false;
    },
    [toast],
  );
  const confirmExport = useCallback((id: string) => settle(id, 'confirm'), [settle]);
  const cancelReservation = useCallback((id: string) => settle(id, 'cancel'), [settle]);

  const reset = useCallback(() => {
    setState({
      token: null,
      expiresAt: null,
      error: null,
      loading: false,
      creditsRemaining: null,
      reservationId: null,
      retry: false,
    });
  }, []);

  return { ...state, requestToken, confirmExport, cancelReservation, reset };
}
