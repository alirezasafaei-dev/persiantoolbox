'use client';

import { useId } from 'react';

export default function DocumentField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  disabled,
  inputClass,
  labelClass,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  inputClass?: string;
  labelClass?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass ?? 'block text-sm text-(--text-secondary) mb-1'}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        aria-description={type === 'date' ? 'تاریخ میلادی' : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={
          inputClass ??
          'w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2.5 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:outline-hidden focus:ring-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed'
        }
      />
    </div>
  );
}
