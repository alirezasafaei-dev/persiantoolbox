'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';

type ContractDraft<T> = {
  id: string;
  data: T;
  selectedPremiumClauses: string[];
  createdAt: string;
  updatedAt: string;
};

type Props<T> = {
  storage: {
    readDrafts: () => ContractDraft<T>[] | null;
    saveDraft: (draft: ContractDraft<T>) => boolean;
    deleteDraft: (id: string) => boolean;
    createDraftId: () => string;
    canSaveDraft: () => boolean;
  };
  initial: T;
  createNew?: () => T;
  data: T;
  selected: string[];
  restore: (data: T, selected: string[]) => void;
  premium: boolean;
  disabled: boolean;
};

function validDraft<T extends { additionalClauses: string[] }>(draft: ContractDraft<T>) {
  const values = draft.data;
  return (
    values &&
    typeof values === 'object' &&
    !Array.isArray(values) &&
    Array.isArray(values.additionalClauses) &&
    values.additionalClauses.every((item) => typeof item === 'string') &&
    Object.entries(values).every(
      ([key, value]) => key === 'additionalClauses' || typeof value === 'string',
    ) &&
    Array.isArray(draft.selectedPremiumClauses) &&
    draft.selectedPremiumClauses.every((id) => typeof id === 'string') &&
    Number.isFinite(Date.parse(draft.updatedAt)) &&
    Number.isFinite(Date.parse(draft.createdAt))
  );
}

export default function ContractDraftActions<T extends { additionalClauses: string[] }>({
  storage,
  initial,
  createNew,
  data,
  selected,
  restore,
  premium,
  disabled,
}: Props<T>) {
  const [drafts, setDrafts] = useState<ContractDraft<T>[]>([]);
  const [current, setCurrent] = useState<ContractDraft<T> | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const collection = storage.readDrafts();
    if (!collection?.every(validDraft)) {
      if (createNew) {
        restore(createNew(), []);
      }
      setUnreadable(true);
      return;
    }
    // Older versions restored the last appended draft. Keep that tie-break when timestamps match.
    const newest = collection
      .slice()
      .reverse()
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    setDrafts(newest);
    const latest = newest[0];
    if (latest) {
      setCurrent(latest);
      restore({ ...initial, ...latest.data }, latest.selectedPremiumClauses);
    } else if (createNew) {
      restore(createNew(), []);
    }
  }, [initial, storage, restore, createNew]);

  function selectDraft(draft: ContractDraft<T> | null) {
    setCurrent(draft);
    restore(
      draft ? { ...initial, ...draft.data } : (createNew?.() ?? { ...initial }),
      draft?.selectedPremiumClauses ?? [],
    );
    setDeleting(false);
    setError('');
    setMessage('');
  }

  function canWrite() {
    setError('');
    setMessage('');
    const collection = storage.readDrafts();
    if (!collection?.every(validDraft)) {
      setUnreadable(true);
      return false;
    }
    if (
      current &&
      collection.find((item) => item.id === current.id)?.updatedAt !== current.updatedAt
    ) {
      setError(
        'این پیش‌نویس در صفحه دیگری تغییر کرده یا حذف شده است. پیش از بازخوانی، تغییرات خود را کپی کنید.',
      );
      return false;
    }
    return true;
  }

  function save() {
    if (!canWrite()) {
      return;
    }
    if (!current && !premium && !storage.canSaveDraft()) {
      setError('ظرفیت پیش‌نویس رایگان تکمیل است. یک پیش‌نویس قبلی را ویرایش یا حذف کنید.');
      return;
    }
    const now = new Date().toISOString();
    const id = current?.id ?? storage.createDraftId();
    const saved = storage.saveDraft({
      id,
      data,
      selectedPremiumClauses: selected,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
    const collection = saved ? storage.readDrafts() : null;
    const record = collection?.find((item) => item.id === id);
    if (!record || !collection) {
      setError('ذخیره انجام نشد. فضای خالی و دسترسی مرورگر به حافظه این دستگاه را بررسی کنید.');
      return;
    }
    setDrafts(collection);
    setCurrent(record);
    setMessage('پیش‌نویس روی این دستگاه ذخیره شد.');
  }

  function remove() {
    if (!current || !canWrite()) {
      return;
    }
    if (!storage.deleteDraft(current.id)) {
      setError('حذف پیش‌نویس تأیید نشد. دسترسی مرورگر به حافظه این دستگاه را بررسی کنید.');
      return;
    }
    setDrafts((prev) => prev.filter((item) => item.id !== current.id));
    selectDraft(null);
    setMessage('پیش‌نویس از این دستگاه حذف شد.');
  }

  return (
    <section
      aria-label="پیش‌نویس این دستگاه"
      className="space-y-3 rounded-lg border border-(--border-light) p-3"
    >
      <p className="text-sm text-(--text-secondary)">
        ذخیره خودکار خاموش است. اطلاعات ذخیره‌شده در این مرورگر برای سایر استفاده‌کنندگان این دستگاه
        قابل مشاهده است.
      </p>
      {unreadable ? (
        <p role="alert" className="text-sm text-danger">
          خواندن پیش‌نویس‌ها ممکن نیست. داده‌های قبلی دست‌نخورده باقی می‌مانند.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {drafts.length > 0 && (
          <select
            aria-label="انتخاب پیش‌نویس"
            value={current?.id ?? ''}
            disabled={disabled || unreadable || deleting}
            onChange={(e) => selectDraft(drafts.find((item) => item.id === e.target.value) ?? null)}
            className="max-w-full rounded-lg border border-(--border-light) bg-(--surface) p-2 text-sm text-(--text-primary)"
          >
            <option value="">قرارداد جدید</option>
            {drafts.map((item, index) => (
              <option value={item.id} key={item.id}>
                پیش‌نویس {(index + 1).toLocaleString('fa-IR')} ـ{' '}
                {new Date(item.updatedAt).toLocaleString('fa-IR')}
              </option>
            ))}
          </select>
        )}
        <Button variant="secondary" disabled={unreadable || disabled || deleting} onClick={save}>
          ذخیره پیش‌نویس روی این دستگاه
        </Button>
        {current ? (
          deleting ? (
            <>
              <Button variant="secondary" disabled={disabled || unreadable} onClick={remove}>
                تأیید حذف از این دستگاه
              </Button>
              <Button variant="tertiary" onClick={() => setDeleting(false)}>
                انصراف
              </Button>
            </>
          ) : (
            <Button
              variant="tertiary"
              disabled={disabled || unreadable}
              onClick={() => setDeleting(true)}
            >
              حذف پیش‌نویس
            </Button>
          )
        ) : null}
      </div>
      {message ? (
        <p role="status" className="text-sm text-(--text-secondary)">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
