'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import FinanceRemoval from './FinanceRemoval';
import SavedFinanceCalculations from './SavedFinanceCalculations';
import { Button, Card } from '@/components/ui';
import Link from 'next/link';

type Scenario = {
  id: string;
  title: string;
  scenario_type: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  notes: string;
  created_at: number;
  updated_at: number;
};

const REPORT_MAP: Record<string, { path: string; label: string }> = {
  check_penalty: { path: '/tools/report-generator', label: 'گزارش خسارت چک' },
  mahr: { path: '/tools/report-generator', label: 'گزارش مهریه' },
  debt_adjustment: { path: '/tools/report-generator', label: 'گزارش تعدیل بدهی' },
};

const SCENARIO_TYPES: Record<string, string> = {
  salary: 'محاسبه حقوق',
  loan: 'محاسبه وام',
  tax: 'محاسبه مالیات',
  investment: 'سرمایه‌گذاری',
  inflation: 'تورم',
  check_penalty: 'خسارت چک',
  vat: 'مالیات ارزش افزوده',
  mahr: 'مهریه',
  hiring_cost: 'هزینه استخدام',
  profit_margin: 'حاشیه سود',
};

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(timestamp));
}

function parseScenario(record: unknown): Scenario {
  if (!record || typeof record !== 'object') {
    throw new Error('Invalid scenario');
  }
  const item = record as Scenario;
  const asTime = (value: unknown) => {
    const date = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    if (
      typeof date !== 'number' ||
      !Number.isSafeInteger(date) ||
      !Number.isFinite(new Date(date).getTime())
    ) {
      throw new Error('Invalid scenario time');
    }
    return date;
  };
  if (
    typeof item.id !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(item.id) ||
    typeof item.title !== 'string' ||
    typeof item.scenario_type !== 'string' ||
    !item.inputs ||
    typeof item.inputs !== 'object' ||
    Array.isArray(item.inputs)
  ) {
    throw new Error('Invalid scenario fields');
  }
  return { ...item, updated_at: asTime(item.updated_at), created_at: asTime(item.created_at) };
}

export default function FinancialDashboard() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<Scenario | null>(null);
  const [removeError, setRemoveError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pending = useRef(false);
  const sequence = useRef(0);

  const invalidate = useCallback(() => {
    sequence.current++;
  }, []);
  const hide = useCallback(() => {
    invalidate();
    setStatus('loading');
    setScenarios([]);
    setSelectedIds([]);
    setConfirm(null);
    setRemoveError(false);
  }, [invalidate]);

  const loadScenarios = useCallback(async () => {
    hide();
    const id = sequence.current;
    try {
      const response = await fetch('/api/financial/scenarios', {
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      const data = response.ok ? await response.json() : null;
      if (data?.ok !== true || !Array.isArray(data.scenarios)) {
        throw new Error('Scenarios unavailable');
      }
      const list: Scenario[] = data.scenarios.map(parseScenario);
      if (new Set(list.map((item) => item.id)).size !== list.length) {
        throw new Error('Ambiguous scenario list');
      }
      if (sequence.current !== id) {
        return;
      }
      setScenarios(list);
      setStatus('ready');
    } catch {
      if (sequence.current === id) {
        setStatus('error');
      }
    }
  }, [hide]);

  useEffect(() => {
    const reload = () => void loadScenarios();
    const visibility = () => (document.hidden ? hide() : reload());
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) {
        reload();
      }
    };
    reload();
    window.addEventListener('focus', reload);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restored);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      invalidate();
      window.removeEventListener('focus', reload);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restored);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [loadScenarios, hide, invalidate]);

  async function deleteScenario() {
    if (!confirm || pending.current) {
      return;
    }
    const { id } = confirm;
    const ownerVersion = sequence.current;
    pending.current = true;
    setDeleting(true);
    setRemoveError(false);
    setConfirm(null);
    try {
      const response = await fetch(`/api/financial/scenarios/${id}`, {
        method: 'DELETE',
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok || (await response.json())?.ok !== true) {
        throw new Error('Removal unconfirmed');
      }
      if (sequence.current !== ownerVersion) {
        // A refresh may have raced a successful removal. Get the current account's list.
        if (!document.hidden) {
          await loadScenarios();
        }
        return;
      }
      setScenarios((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    } catch {
      if (sequence.current === ownerVersion) {
        setRemoveError(true);
      }
    } finally {
      pending.current = false;
      setDeleting(false);
    }
  }

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id].slice(0, 3),
    );
  const selectedScenarios = scenarios.filter((item) => selectedIds.includes(item.id));
  const inputNames = Array.from(
    new Set(selectedScenarios.flatMap((item) => Object.keys(item.inputs))),
  );
  return (
    <div className="min-w-0 space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-(--text-primary)">داشبورد مالی</h1>
        <Link prefetch={false} href="/loan" className="text-sm text-primary underline">
          سناریوی جدید وام در مرورگر
        </Link>
      </div>
      <p className="text-sm text-(--text-secondary)">
        ذخیره از داخل ابزارها در این مرورگر انجام می‌شود. در بخش حساب فقط سناریوهای موجود روی سرور
        را می‌بینید.
      </p>
      <h2 className="text-lg font-bold">سناریوهای حساب</h2>
      {status === 'loading' && <p role="status">در حال دریافت سناریوها…</p>}
      {status === 'error' && (
        <div className="space-y-3">
          <p role="alert">
            دریافت سناریوهای حساب با خطا مواجه شد. ورود به حساب و اتصال را بررسی کنید.
          </p>
          <Button onClick={() => void loadScenarios()}>تلاش مجدد</Button>
        </div>
      )}
      {status === 'ready' && !scenarios.length && <p>هنوز سناریویی در حساب ذخیره نشده است.</p>}
      {removeError ? (
        <div className="space-y-2">
          <p role="alert">
            سناریو حذف نشد یا تأیید حذف دریافت نشد. پیش از تلاش دوباره، فهرست را به‌روز کنید.
          </p>
          <Button variant="secondary" onClick={() => void loadScenarios()}>
            به‌روزرسانی فهرست حساب
          </Button>
        </div>
      ) : null}
      {confirm ? (
        <FinanceRemoval
          key={confirm.id}
          question={`سناریوی «${confirm.title}» برای همیشه از حساب حذف شود؟`}
          label="تأیید حذف از حساب"
          onCancel={() => setConfirm(null)}
          onConfirm={() => void deleteScenario()}
        />
      ) : null}
      {scenarios.length > 0 && (
        <>
          {scenarios.length > 1 && (
            <p className="text-xs">برای مقایسه، دو یا سه سناریو را انتخاب کنید.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {scenarios.map((scenario) => {
              const checked = selectedIds.includes(scenario.id);
              const report = Object.hasOwn(REPORT_MAP, scenario.scenario_type)
                ? REPORT_MAP[scenario.scenario_type]
                : undefined;
              return (
                <article
                  key={scenario.id}
                  className={`min-w-0 rounded-lg border p-4 ${checked ? 'border-primary' : 'border-(--border-light)'}`}
                >
                  <label className="flex items-start gap-3 text-sm font-bold">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && selectedIds.length >= 3}
                      onChange={() => toggleSelect(scenario.id)}
                    />
                    <span>{scenario.title}</span>
                  </label>
                  <p className="mt-2 text-sm text-(--text-secondary)">
                    {Object.hasOwn(SCENARIO_TYPES, scenario.scenario_type)
                      ? SCENARIO_TYPES[scenario.scenario_type]
                      : scenario.scenario_type}
                  </p>
                  <time
                    className="mt-1 block text-xs text-(--text-muted)"
                    dateTime={new Date(scenario.updated_at).toISOString()}
                  >
                    {formatDate(scenario.updated_at)}
                  </time>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {report ? (
                      <Link
                        prefetch={false}
                        href={report.path}
                        className="text-sm text-primary underline"
                      >
                        {report.label}
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="min-h-11 px-2 text-sm text-danger underline"
                      disabled={deleting}
                      aria-label={`حذف ${scenario.title}`}
                      onClick={() => {
                        setRemoveError(false);
                        setConfirm(scenario);
                      }}
                    >
                      حذف
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      {selectedScenarios.length >= 2 && (
        <Card className="p-4">
          <div className="text-sm font-bold text-(--text-primary) mb-2">
            مقایسه {selectedScenarios.length} سناریو
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">مقایسه سناریوها</caption>
              <thead>
                <tr className="border-b border-(--border-light)">
                  <th scope="col" className="py-2 px-3 text-right text-(--text-muted)">
                    ویژگی
                  </th>
                  {selectedScenarios.map((s) => (
                    <th
                      key={s.id}
                      scope="col"
                      className="py-2 px-3 text-right text-(--text-primary)"
                    >
                      {s.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inputNames.map((key) => (
                  <tr key={key} className="border-b border-(--border-light)">
                    <td className="py-2 px-3 text-(--text-muted)">{key}</td>
                    {selectedScenarios.map((s) => (
                      <td key={s.id} className="py-2 px-3 text-(--text-primary)">
                        {Object.hasOwn(s.inputs, key) ? String(s.inputs[key] ?? '-') : '-'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <SavedFinanceCalculations />
      <div className="flex flex-wrap gap-3">
        <Link href="/tools/report-generator" className="text-sm text-primary hover:underline">
          ساخت گزارش مالی
        </Link>
        <Link href="/tools/invoice-generator" className="text-sm text-primary hover:underline">
          ساخت فاکتور
        </Link>
      </div>
    </div>
  );
}
