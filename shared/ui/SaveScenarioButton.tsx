'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { saveFinanceCalculation, type FinanceToolId } from '@/shared/analytics/financeSaved';
import Button from '@/shared/ui/Button';

type Props = {
  tool: FinanceToolId;
  title: string;
  summary: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  disabled?: boolean;
  label?: string;
};

export default function SaveScenarioButton({ disabled, label, ...calc }: Props) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [notice, setNotice] = useState<{ saved: boolean; version: string } | null>(null);
  const version = JSON.stringify(calc);
  const current = notice?.version === version ? notice : null;

  async function save() {
    if (pending.current || disabled) {
      return;
    }
    pending.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await saveFinanceCalculation(calc);
      setNotice({ saved: true, version });
    } catch {
      setNotice({ saved: false, version });
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-2 text-sm">
      <Button
        variant={label ? 'primary' : 'secondary'}
        onClick={save}
        disabled={disabled === true || busy}
        aria-busy={busy}
      >
        {label ?? 'ذخیره سناریو'}
      </Button>
      <p className="text-xs text-(--text-secondary)">
        فقط در همین مرورگر ذخیره می‌شود. در دستگاه مشترک، ذخیره‌های مهمان برای مهمان‌های دیگر هم
        قابل مشاهده است.
      </p>
      {current?.saved ? (
        <p role="status" className="font-semibold text-success">
          نتیجه در این مرورگر ذخیره شد.{' '}
          <Link prefetch={false} href="/history#finance" className="underline">
            مدیریت ذخیره‌ها
          </Link>
        </p>
      ) : null}
      {current && !current.saved ? (
        <p role="alert" className="text-danger">
          محاسبه ذخیره نشد. اتصال، دسترسی به حافظه و ظرفیت فهرست را بررسی کنید و دوباره تلاش کنید.
        </p>
      ) : null}
    </div>
  );
}
