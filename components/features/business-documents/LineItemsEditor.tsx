'use client';

import { useCallback } from 'react';
import { Button } from '@/components/ui';
import type { BusinessLineItem, BusinessNumber } from '@/lib/business-documents/types';
import { editedAmount, type businessAmounts } from '@/lib/business-documents/calculations';
import Input from '@/shared/ui/Input';

type Props = {
  amounts: ReturnType<typeof businessAmounts>;
  items: BusinessLineItem[];
  discountPercent: BusinessNumber;
  taxPercent: BusinessNumber;
  errors: Record<string, string>;
  onUpdate: (items: BusinessLineItem[]) => void;
  onDiscountChange: (pct: BusinessNumber) => void;
  onTaxChange: (pct: BusinessNumber) => void;
};

const UNITS = ['عدد', 'ساعت', 'روز', 'متر', 'کیلوگرم', 'بسته'];

function createEmptyItem(): BusinessLineItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    quantity: 1,
    unitPrice: '',
    unit: 'عدد',
  };
}

export default function LineItemsEditor({
  items,
  amounts,
  discountPercent,
  taxPercent,
  errors,
  onUpdate,
  onDiscountChange,
  onTaxChange,
}: Props) {
  const addItem = useCallback(() => {
    onUpdate([...items, createEmptyItem()]);
  }, [items, onUpdate]);

  const removeItem = useCallback(
    (id: string) => {
      if (items.length <= 1) {
        return;
      }
      onUpdate(items.filter((item) => item.id !== id));
    },
    [items, onUpdate],
  );

  const updateItem = useCallback(
    (id: string, field: keyof BusinessLineItem, value: string | number) => {
      onUpdate(items.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
    },
    [items, onUpdate],
  );

  return (
    <div className="space-y-4">
      {!!errors['items'] && (
        <p className="text-sm text-danger" role="alert">
          {errors['items']}
        </p>
      )}

      <div className="min-w-0">
        <table className="block w-full text-sm md:table" aria-label="اقلام سند">
          <thead className="sr-only md:not-sr-only">
            <tr className="border-b border-(--border-light)">
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary) w-12">
                ردیف
              </th>
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary)">
                شرح
              </th>
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary) w-28">
                واحد
              </th>
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary) w-20">
                تعداد
              </th>
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary) w-28">
                قیمت واحد (تومان)
              </th>
              <th className="py-2 px-2 text-right text-xs font-semibold text-(--text-secondary) w-28">
                جمع
              </th>
              <th className="py-2 px-2 w-10" />
            </tr>
          </thead>
          <tbody className="grid gap-3 md:table-row-group">
            {amounts.lines.map(({ item, amount }, idx) => (
              <tr
                key={item.id}
                className="grid min-w-0 grid-cols-2 gap-2 rounded-lg border border-(--border-light) p-2 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0"
              >
                <td className="col-start-1 row-start-1 text-xs font-bold text-(--text-muted) md:text-center md:px-2 md:py-2">
                  <span className="md:hidden">ردیف </span>
                  {(idx + 1).toLocaleString('fa-IR')}
                </td>
                <td className="col-span-2 min-w-0 md:py-2 md:px-2">
                  <span
                    className="mb-1 block text-xs text-(--text-secondary) md:hidden"
                    aria-hidden="true"
                  >
                    شرح کالا یا خدمت
                  </span>
                  <Input
                    id={`item-${idx}-description`}
                    error={errors[`item-${idx}-description`]}
                    announceError
                    placeholder="شرح کالا/خدمت"
                    value={item.description}
                    onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                    aria-label="شرح کالا یا خدمت"
                    className="min-w-0 px-2! py-1.5! text-sm"
                  />
                </td>
                <td className="min-w-0 md:py-2 md:px-2">
                  <span
                    className="mb-1 block text-xs text-(--text-secondary) md:hidden"
                    aria-hidden="true"
                  >
                    واحد
                  </span>
                  <select
                    value={item.unit ?? 'عدد'}
                    onChange={(e) => updateItem(item.id, 'unit', e.target.value)}
                    aria-label="واحد"
                    className="w-full rounded-md border border-(--border-light) bg-(--surface-1) px-2 py-1.5 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary/50"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="min-w-0 md:py-2 md:px-2">
                  <span
                    className="mb-1 block text-xs text-(--text-secondary) md:hidden"
                    aria-hidden="true"
                  >
                    تعداد
                  </span>
                  <Input
                    id={`item-${idx}-quantity`}
                    error={errors[`item-${idx}-quantity`]}
                    announceError
                    inputMode="decimal"
                    dir="ltr"
                    value={item.quantity}
                    onChange={(e) => updateItem(item.id, 'quantity', editedAmount(e.target.value))}
                    aria-label="تعداد"
                    className="min-w-0 px-2! py-1.5! text-sm text-center"
                  />
                </td>
                <td className="col-span-2 min-w-0 md:py-2 md:px-2">
                  <span
                    className="mb-1 block text-xs text-(--text-secondary) md:hidden"
                    aria-hidden="true"
                  >
                    قیمت واحد (تومان)
                  </span>
                  <Input
                    id={`item-${idx}-unitPrice`}
                    error={errors[`item-${idx}-unitPrice`]}
                    announceError
                    inputMode="decimal"
                    dir="ltr"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(item.id, 'unitPrice', editedAmount(e.target.value))}
                    aria-label="قیمت واحد"
                    className="min-w-0 px-2! py-1.5! text-sm text-center"
                  />
                </td>
                <td className="col-span-2 [overflow-wrap:anywhere] py-2 text-sm text-(--text-secondary) md:px-2 md:text-center md:text-xs">
                  <span className="md:hidden">جمع ردیف </span>
                  {amount}
                </td>
                <td className="col-start-2 row-start-1 text-left md:py-2 md:px-2 md:text-center">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-danger hover:text-danger/80 text-sm font-bold p-1"
                      aria-label="حذف ردیف"
                    >
                      <span className="md:hidden">حذف ردیف</span>
                      <span className="hidden md:inline">✕</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Button variant="tertiary" size="sm" onClick={addItem} disabled={items.length >= 1000}>
        + افزودن ردیف
      </Button>

      {items.length >= 1000 && <p role="status">حداکثر ۱۰۰۰ ردیف در هر سند قابل ثبت است.</p>}
      <div className="border-t border-(--border-light) pt-4 grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Input
            id="discount-percent"
            label="درصد تخفیف"
            inputMode="decimal"
            announceError
            error={errors['discount-percent']}
            value={discountPercent}
            onChange={(e) => onDiscountChange(editedAmount(e.target.value))}
            placeholder="۰"
            dir="ltr"
          />
        </div>
        <div className="space-y-2">
          <Input
            id="tax-percent"
            label="درصد مالیات"
            inputMode="decimal"
            announceError
            error={errors['tax-percent']}
            value={taxPercent}
            onChange={(e) => onTaxChange(editedAmount(e.target.value))}
            placeholder="۰"
            dir="ltr"
          />
        </div>
      </div>

      <AmountSummary rows={amounts.summary} />
    </div>
  );
}

const summaryClasses = {
  subtotal: 'text-(--text-secondary)',
  discountAmount: 'text-danger',
  taxAmount: 'text-(--text-secondary)',
  grandTotal: 'font-bold text-(--text-primary) border-t border-(--border-light) pt-2',
};

export function AmountSummary({ rows }: { rows: ReturnType<typeof businessAmounts>['summary'] }) {
  if (!rows.length) {
    return null;
  }
  return (
    <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-2">
      {rows.map(({ key, label, value }) => (
        <div
          key={key}
          className={`flex flex-wrap justify-between gap-1 text-sm ${summaryClasses[key]}`}
        >
          <span>{label}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{value}</span>
        </div>
      ))}
    </div>
  );
}
