'use client';

import type { ContractField } from '@/lib/contract-tools/types';
import PaymentScheduleFields from './PaymentScheduleFields';
import Input from '@/shared/ui/Input';

type Props = {
  fields: ContractField[];
  values: Record<string, string>;
  errors: Record<string, string>;
  onChange: (fieldId: string, value: string) => void;
};

export default function ContractFormFields({ fields, values, errors, onChange }: Props) {
  const grouped = fields.reduce<Record<string, ContractField[]>>((acc, field) => {
    const group = acc[field.group];
    if (group) {
      group.push(field);
    } else {
      acc[field.group] = [field];
    }
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      {Object.entries(grouped).map(([groupKey, groupFields]) => {
        const groupLabel = groupFields[0]?.groupLabel ?? groupKey;
        return (
          <fieldset key={groupKey} className="min-w-0 space-y-3">
            <legend className="w-full text-sm font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
              {groupLabel}
            </legend>
            <div className="grid gap-4 md:grid-cols-2">
              {groupFields.map((field) =>
                field.id === 'paymentStructure' ? (
                  <PaymentScheduleFields
                    key={field.id}
                    values={values}
                    error={errors[field.id]}
                    onChange={(value) => onChange(field.id, value)}
                  />
                ) : (
                  <div
                    key={field.id}
                    className={field.type === 'textarea' ? 'min-w-0 md:col-span-2' : 'min-w-0'}
                  >
                    <label
                      htmlFor={field.id}
                      className="block text-xs font-semibold text-(--text-secondary) mb-1"
                    >
                      {field.label}
                      {field.required ? <span className="text-danger ms-1">*</span> : null}
                    </label>
                    {(() => {
                      if (field.type === 'textarea') {
                        return (
                          <textarea
                            id={field.id}
                            value={values[field.id] ?? ''}
                            onChange={(e) => onChange(field.id, e.target.value)}
                            placeholder={field.placeholder}
                            rows={3}
                            aria-label={field.label}
                            className={
                              'w-full rounded-md border bg-(--surface-1) ' +
                              'px-3 py-2 text-sm text-(--text-primary) focus:outline-hidden ' +
                              `focus:ring-2 focus:ring-primary/50 ${
                                errors[field.id] ? 'border-danger' : 'border-(--border-light)'
                              }`
                            }
                            aria-invalid={!!errors[field.id]}
                            aria-describedby={errors[field.id] ? `${field.id}-error` : undefined}
                          />
                        );
                      }
                      if (field.type === 'select') {
                        return (
                          <select
                            id={field.id}
                            value={values[field.id] ?? ''}
                            onChange={(e) => onChange(field.id, e.target.value)}
                            aria-label={field.label}
                            className={
                              'w-full rounded-md border bg-(--surface-1) ' +
                              'px-3 py-2 text-sm text-(--text-primary) focus:outline-hidden ' +
                              `focus:ring-2 focus:ring-primary/50 ${
                                errors[field.id] ? 'border-danger' : 'border-(--border-light)'
                              }`
                            }
                            aria-invalid={!!errors[field.id]}
                            aria-describedby={errors[field.id] ? `${field.id}-error` : undefined}
                          >
                            <option value="">انتخاب کنید...</option>
                            {field.options?.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        );
                      }
                      return (
                        <Input
                          id={field.id}
                          type={field.type === 'date' ? 'date' : 'text'}
                          value={values[field.id] ?? ''}
                          onChange={(e) => onChange(field.id, e.target.value)}
                          placeholder={field.placeholder}
                          {...(errors[field.id] ? { error: errors[field.id] } : {})}
                        />
                      );
                    })()}
                    {errors[field.id] && (field.type === 'select' || field.type === 'textarea') ? (
                      <p id={`${field.id}-error`} className="mt-1 text-xs text-danger" role="alert">
                        {errors[field.id]}
                      </p>
                    ) : null}
                  </div>
                ),
              )}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
