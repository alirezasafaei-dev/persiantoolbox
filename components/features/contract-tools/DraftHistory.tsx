'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui';
import type { ContractTemplateId } from '@/lib/contract-tools/types';
import { readDrafts, deleteDraft, type DraftRecord } from '@/lib/contract-tools/draft-storage';

type Props = {
  templateId: ContractTemplateId;
  onLoadDraft: (draft: DraftRecord) => void;
  onDeleted?: (id: string) => void;
};

function formatDateShort(ts: number): string {
  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ts));
}

export default function DraftHistory({ templateId, onLoadDraft, onDeleted }: Props) {
  const [drafts, setDrafts] = useState<DraftRecord[] | null>([]);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(readDrafts(templateId));
  }, [templateId]);

  const handleDelete = (draftId: string) => {
    const deleted = deleteDraft(templateId, draftId);
    setDeleteFailed(!deleted);
    if (deleted) {
      onDeleted?.(draftId);
      setDrafts(readDrafts(templateId));
    }
    setConfirmDelete(null);
  };

  if (!drafts) {
    return (
      <p role="alert" className="text-sm text-danger">
        خواندن پیش‌نویس‌های این مرورگر ممکن نشد. اطلاعات قبلی بازنویسی نمی‌شود.
      </p>
    );
  }
  if (drafts.length === 0) {
    return null;
  }

  return (
    <details className="space-y-3">
      <summary className="cursor-pointer text-sm font-bold text-(--text-primary)">
        بازیابی یا حذف پیش‌نویس‌های {templateId === 'rental-lease' ? 'اجاره' : 'پیمانکاری'} (
        {drafts.length})
      </summary>
      {deleteFailed ? (
        <p role="alert" className="text-danger">
          حذف انجام نشد. دسترسی مرورگر به محل ذخیره را بررسی کنید.
        </p>
      ) : null}
      <div className="space-y-2">
        {drafts.map((draft) => (
          <div
            key={draft.id}
            className="flex flex-wrap gap-2 items-center justify-between rounded-md border border-(--border-light) bg-(--surface-1) p-3"
          >
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-(--text-primary) truncate">
                {draft.name || `پیش‌نویس ${formatDateShort(draft.createdAt)}`}
              </div>
              <div className="text-xs text-(--text-muted) mt-0.5">
                آخرین ویرایش: {formatDateShort(draft.updatedAt)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="tertiary" size="sm" onClick={() => onLoadDraft(draft)}>
                بارگذاری
              </Button>
              {confirmDelete === draft.id ? (
                <div className="flex items-center gap-1">
                  <Button variant="tertiary" size="sm" onClick={() => setConfirmDelete(null)}>
                    انصراف
                  </Button>
                  <Button
                    size="sm"
                    className="bg-danger text-(--text-inverted)"
                    onClick={() => handleDelete(draft.id)}
                  >
                    حذف
                  </Button>
                </div>
              ) : (
                <Button variant="tertiary" size="sm" onClick={() => setConfirmDelete(draft.id)}>
                  حذف
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
