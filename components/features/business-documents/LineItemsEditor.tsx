'use client';

import { useCallback } from 'react';
import { Button } from '@/components/ui';
import type { BusinessLineItem } from '@/lib/business-documents/types';
import { calculateTotals, formatCurrency } from '@/lib/business-documents/calculations';
import Input from '@/shared/ui/Input';

type Props = {
  amountLabel: string;
  items: BusinessLineItem[];
  discountPercent: number;
  taxPercent: number;
  errors: string[];
  onUpdate: (items: BusinessLineItem[]) => void;
  onDiscountChange: (pct: number) => void;
  onTaxChange: (pct: number) => void;
};

const UNITS = ['عدد', 'ساعت', 'روز', 'متر', 'کیلوگرم', 'بسته'];

function createEmptyItem(): BusinessLineItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    quantity: 1,
    unitPrice: 0,
    unit: 'عدد',
  };
}

export default function LineItemsEditor({
  items,
  amountLabel,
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

  const { subtotal, discountAmount, taxAmount, grandTotal } = calculateTotals(
    items,
    discountPercent,
    taxPercent,
  );

  return (
    <div className="space-y-4">
      {errors.length > 0 && (
        <div className="rounded-md border border-danger/20 bg-danger/5 p-3">
          {errors.map((e, i) => (
            <p key={i} className="text-xs text-danger" role="alert">
              {e}
            </p>
          ))}
        </div>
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
            {items.map((item, idx) => (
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
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                    placeholder="شرح کالا/خدمت"
                    aria-label="شرح کالا یا خدمت"
                    className="w-full rounded-md border border-(--border-light) bg-(--surface-1) px-3 py-1.5 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary/50"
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
                  <input
                    type="number"
                    min={0}
                    value={item.quantity || ''}
                    onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))}
                    aria-label="تعداد"
                    className="w-full rounded-md border border-(--border-light) bg-(--surface-1) px-2 py-1.5 text-sm text-(--text-primary) text-center focus:outline-hidden focus:ring-2 focus:ring-primary/50"
                  />
                </td>
                <td className="col-span-2 min-w-0 md:py-2 md:px-2">
                  <span
                    className="mb-1 block text-xs text-(--text-secondary) md:hidden"
                    aria-hidden="true"
                  >
                    قیمت واحد (تومان)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={item.unitPrice || ''}
                    onChange={(e) => updateItem(item.id, 'unitPrice', Number(e.target.value))}
                    aria-label="قیمت واحد"
                    className="w-full rounded-md border border-(--border-light) bg-(--surface-1) px-2 py-1.5 text-sm text-(--text-primary) text-center focus:outline-hidden focus:ring-2 focus:ring-primary/50"
                  />
                </td>
                <td className="col-span-2 break-words py-2 text-sm text-(--text-secondary) md:px-2 md:text-center md:text-xs">
                  <span className="md:hidden">جمع ردیف </span>
                  {formatCurrency(item.quantity * item.unitPrice)}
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
            type="number"
            min={0}
            max={100}
            value={discountPercent || ''}
            onChange={(e) => onDiscountChange(Number(e.target.value))}
            placeholder="۰"
            dir="ltr"
          />
        </div>
        <div className="space-y-2">
          <Input
            id="tax-percent"
            label="درصد مالیات"
            type="number"
            min={0}
            max={100}
            value={taxPercent || ''}
            onChange={(e) => onTaxChange(Number(e.target.value))}
            placeholder="۰"
            dir="ltr"
          />
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-2">
        <div className="flex justify-between text-sm text-(--text-secondary)">
          <span>جمع کل</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between text-sm text-danger">
            <span>تخفیف</span>
            <span>-{formatCurrency(discountAmount)}</span>
          </div>
        )}
        {taxAmount > 0 && (
          <div className="flex justify-between text-sm text-(--text-secondary)">
            <span>مالیات</span>
            <span>{formatCurrency(taxAmount)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm font-bold text-(--text-primary) border-t border-(--border-light) pt-2">
          <span>{amountLabel}</span>
          <span>{formatCurrency(grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}
