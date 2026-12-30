'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  clearSavedFinanceCalculations,
  getSavedFinanceCalculations,
  hasScopedFinanceRecords,
  financeScope,
  onFinanceSavedUpdate,
  deleteSavedFinanceCalculation,
  exportSavedCalculations,
  type FinanceToolId,
  type SavedFinanceCalculation,
} from '@/shared/analytics/financeSaved';
import FinanceRemoval from './FinanceRemoval';
import Button from '@/shared/ui/Button';

type Props = {
  tool?: FinanceToolId;
};

const TOOL_LABELS: Record<string, string> = {
  loan: 'وام',
  salary: 'حقوق',
  interest: 'سود بانکی',
  'currency-converter': 'مبدل ارز',
  'inflation-calculator': 'تورم',
  'investment-calculator': 'سرمایه‌گذاری',
  'tax-calculator': 'مالیات',
  'insurance-calculator': 'بیمه',
  'bonus-calculator': 'عیدی',
  'severance-calculator': 'سنوات',
  'leave-calculator': 'مرخصی',
  'overtime-calculator': 'اضافه کاری',
  'retirement-calculator': 'بازنشستگی',
  'real-purchasing-power': 'قدرت خرید',
  'rent-vs-buy': 'اجاره یا خرید',
  'bank-rate-comparator': 'مقایسه نرخ بانک',
  'living-cost': 'هزینه زندگی',
  'loan-vs-investment': 'وام یا سرمایه‌گذاری',
};

function toolLabel(tool: FinanceToolId): string {
  return TOOL_LABELS[tool] ?? tool;
}

type Snapshot = { scope: string | null; items: SavedFinanceCalculation[] };
type Action =
  | { kind: 'clear' }
  | { kind: 'remove'; id: string }
  | { kind: 'export'; format: 'csv' | 'json' };

export default function SavedFinanceCalculations({ tool }: Props) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState<Exclude<Action, { kind: 'export' }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());
  const [showCompare, setShowCompare] = useState(false);
  const request = useRef(0);

  const invalidate = useCallback(() => {
    request.current++;
  }, []);
  const reset = useCallback(() => {
    invalidate();
    setSnapshot(null);
    setBusy(false);
    setError(false);
    setCompareIds(new Set());
    setShowCompare(false);
    setConfirm(null);
  }, [invalidate]);

  const refresh = useCallback(async () => {
    reset();
    const id = request.current;
    try {
      if (!legacy && !hasScopedFinanceRecords()) {
        setSnapshot({ scope: null, items: [] });
        return;
      }
      const scope = legacy ? 'legacy' : await financeScope();
      if (id !== request.current) {
        return;
      }
      setSnapshot({ scope, items: getSavedFinanceCalculations(tool, scope) });
    } catch {
      if (id === request.current) {
        setError(true);
      }
    }
  }, [legacy, tool, reset]);

  useEffect(() => {
    const reload = () => void refresh();
    const visibility = () => {
      if (document.hidden) {
        reset();
        return;
      }
      reload();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) {
        reload();
      }
    };
    const unsubscribe = onFinanceSavedUpdate(reload);
    reload();
    window.addEventListener('focus', reload);
    window.addEventListener('pagehide', reset);
    window.addEventListener('pageshow', restored);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      invalidate();
      unsubscribe();
      window.removeEventListener('focus', reload);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener('pageshow', restored);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [refresh, reset, invalidate]);

  async function apply(action: Action) {
    if (!snapshot?.scope || busy) {
      return;
    }
    const id = ++request.current;
    setBusy(true);
    setConfirm(null);
    try {
      // Recheck identity and exact contents before exporting or deleting.
      // No new async boundary between this comparison and the local action.
      const current = legacy ? 'legacy' : await financeScope();
      if (id !== request.current) {
        return;
      }
      if (
        current !== snapshot.scope ||
        JSON.stringify(getSavedFinanceCalculations(tool, current)) !==
          JSON.stringify(snapshot.items)
      ) {
        throw new Error('Storage changed');
      }
      if (action.kind === 'export') {
        exportSavedCalculations(action.format, tool, current);
      } else if (action.kind === 'clear') {
        clearSavedFinanceCalculations(tool, current);
      } else {
        deleteSavedFinanceCalculation(action.id, current, tool);
      }
    } catch {
      if (id === request.current) {
        reset();
        setError(true);
      }
    } finally {
      if (id === request.current) {
        setBusy(false);
      }
    }
  }

  const items = snapshot?.items ?? [];
  const toggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < 4) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const currentStorage =
    snapshot?.scope === 'guest'
      ? 'ذخیره‌های مهمان بین مهمان‌های این مرورگر مشترک است.'
      : 'این فهرست فقط در همین مرورگر نگهداری می‌شود و به سرور فرستاده نمی‌شود.';

  const comparedItems = items.filter((item) => compareIds.has(item.id));

  if (tool && snapshot && items.length === 0) {
    return null;
  }
  return (
    <section className="min-w-0 space-y-4 rounded-lg border border-(--border-light) bg-(--surface-1) p-4 [overflow-wrap:anywhere] md:p-5">
      <h3 className="text-lg font-bold text-(--text-primary)">
        {legacy ? 'ذخیره‌های قدیمی بدون حساب' : 'ذخیره‌های مالی این مرورگر'}
        {snapshot ? ` (${items.length.toLocaleString('fa-IR')})` : ''}
      </h3>
      <p className="text-sm text-(--text-secondary)">
        {legacy
          ? 'این موارد ممکن است متعلق به هر یک از کاربران قبلی این مرورگر باشد. به حساب شما اضافه نمی‌شوند.'
          : currentStorage}{' '}
        در دستگاه مشترک، دیگران ممکن است به حافظه مرورگر دسترسی داشته باشند.
      </p>
      {!tool && (
        <Button
          variant="tertiary"
          onClick={() => {
            reset();
            setLegacy((x) => !x);
          }}
        >
          {legacy ? 'بازگشت به ذخیره‌های فعلی' : 'نمایش ذخیره‌های قدیمی این مرورگر'}
        </Button>
      )}
      {error ? (
        <div className="space-y-2">
          <p role="alert">
            بررسی ذخیره‌های این مرورگر انجام نشد یا فهرست تغییر کرده است. دسترسی را بررسی و دوباره
            تلاش کنید.
          </p>
          <Button onClick={() => void refresh()} variant="secondary">
            تلاش مجدد برای نمایش ذخیره‌ها
          </Button>
        </div>
      ) : null}
      {!error && !snapshot ? <p role="status">در حال بررسی ذخیره‌های این مرورگر…</p> : null}
      {snapshot && items.length === 0 ? <p>در این فهرست موردی ذخیره نشده است.</p> : null}
      {items.length > 0 && (
        <>
          <p className="text-xs text-(--text-secondary)">
            برای مقایسه دو تا چهار مورد را انتخاب کنید. خروجی و پاک کردن فهرست فقط شامل موارد همین
            فهرست است.
          </p>
          <div className="flex flex-wrap gap-2">
            {compareIds.size >= 2 && (
              <Button variant="secondary" onClick={() => setShowCompare(!showCompare)}>
                {showCompare ? 'بستن مقایسه' : `مقایسه (${compareIds.size})`}
              </Button>
            )}
            {(['json', 'csv'] as const).map((format) => (
              <Button
                key={format}
                disabled={busy}
                variant="secondary"
                onClick={() => void apply({ kind: 'export', format })}
              >
                خروجی {format.toUpperCase()}
              </Button>
            ))}
            <Button
              variant="tertiary"
              disabled={busy}
              onClick={() => setConfirm({ kind: 'clear' })}
            >
              پاک کردن این فهرست
            </Button>
          </div>
          {confirm ? (
            <FinanceRemoval
              key={confirm.kind === 'clear' ? 'clear' : `remove-${confirm.id}`}
              question={
                confirm.kind === 'clear'
                  ? 'همهٔ موارد نمایش‌داده‌شده در این فهرست برای همیشه پاک شوند؟'
                  : `«${items.find((item) => item.id === confirm.id)?.title}» از این مرورگر حذف شود؟`
              }
              label={confirm.kind === 'clear' ? 'تأیید پاک کردن فهرست' : 'تأیید حذف از مرورگر'}
              onCancel={() => setConfirm(null)}
              onConfirm={() => void apply(confirm)}
            />
          ) : null}
        </>
      )}
      {showCompare && comparedItems.length >= 2 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" role="table">
            <caption className="sr-only">محاسبات ذخیره شده</caption>
            <thead>
              <tr className="border-b border-(--border-light)">
                <th
                  scope="col"
                  className="px-3 py-2 text-start font-semibold text-(--text-primary)"
                >
                  فیلد
                </th>
                {comparedItems.map((item, i) => (
                  <th
                    key={item.id}
                    scope="col"
                    className="px-3 py-2 text-start font-semibold text-(--text-primary)"
                  >
                    سناریو {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-(--border-light)">
                <td className="px-3 py-2 text-(--text-muted)">عنوان</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="px-3 py-2 text-(--text-primary)">
                    {item.title}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-(--border-light)">
                <td className="px-3 py-2 text-(--text-muted)">ابزار</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="px-3 py-2 text-(--text-primary)">
                    {toolLabel(item.tool)}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-(--border-light)">
                <td className="px-3 py-2 text-(--text-muted)">خلاصه</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="px-3 py-2 text-(--text-secondary)">
                    {item.summary}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 text-(--text-muted)">تاریخ</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="px-3 py-2 text-(--text-muted)">
                    {new Date(item.createdAt).toLocaleString('fa-IR')}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="space-y-3">
        {items.map((item) => (
          <article
            key={item.id}
            className={`rounded-md border px-4 py-3 transition-colors ${
              compareIds.has(item.id)
                ? 'border-primary bg-primary/5'
                : 'border-(--border-light) bg-(--surface-2)'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!compareIds.has(item.id) && compareIds.size >= 4}
                    checked={compareIds.has(item.id)}
                    onChange={() => toggleCompare(item.id)}
                    className="rounded"
                    aria-label={`انتخاب برای مقایسه: ${item.title}`}
                  />
                  <div className="text-sm font-semibold text-(--text-primary)">{item.title}</div>
                </div>
                <div className="text-xs text-(--text-muted)">
                  {toolLabel(item.tool)} | {new Date(item.createdAt).toLocaleString('fa-IR')}
                </div>
                <div className="text-sm text-(--text-secondary)">{item.summary}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm({ kind: 'remove', id: item.id })}
                className="min-h-11 px-2 text-sm font-semibold text-danger"
                aria-label={`حذف ${item.title}`}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
