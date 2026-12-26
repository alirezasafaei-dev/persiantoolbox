'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DocumentDraftSession,
  type DocumentIdentity,
  type DocumentStore,
} from '@/lib/document-draft-session';

type Props<T extends DocumentIdentity & { documentType: string }> = {
  type: string;
  draft: T | null;
  store: DocumentStore<T>;
  limit: number;
  onOpen: (identity: DocumentIdentity, saved?: T) => void;
  describe: (draft: T) => string;
  disabled: boolean;
  showList: boolean;
};

export default function DocumentDraftControls<
  T extends DocumentIdentity & { documentType: string },
>({ type, draft, store, limit, onOpen, describe, disabled, showList }: Props<T>) {
  const [session] = useState(() => new DocumentDraftSession(store, type));
  const [choices, setChoices] = useState<T[]>([]);
  const [error, setError] = useState('');
  const [action, setAction] = useState<{ type: 'delete' } | { type: 'switch'; id: string } | null>(
    null,
  );
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState(session.mode);
  const started = useRef(false);
  const opening = useRef('');
  const pending = useRef<null | (() => boolean)>(null);
  const lastDraft = useRef<T | null>(null);
  const max = useRef(limit);

  const update = useCallback(
    (notice = '') => {
      setError(session.error);
      setMode(session.mode);
      setMessage(notice);
      setChoices(session.list() ?? []);
    },
    [session],
  );

  const populate = useCallback(
    (notice = '') => {
      const identity = session.identity();
      opening.current = identity.id;
      setAction(null);
      pending.current = null;
      onOpen(identity, session.current);
      update(notice);
    },
    [onOpen, session, update],
  );

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    session.restore();
    populate(session.current ? 'پیش‌نویس بازیابی شد.' : '');
  }, [populate, session]);

  // A refresh immediately after editing must flush the current draft. Deleting
  // or replacing that draft clears the pending callback before resetting fields.
  useEffect(() => {
    const flush = () => {
      pending.current?.();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);
  useEffect(() => {
    max.current = limit;
  }, [limit]);
  useEffect(() => {
    if (!draft || draft.documentType !== type) {
      return;
    }
    if (opening.current) {
      if (opening.current === draft.id) {
        opening.current = '';
        lastDraft.current = draft;
      }
      return;
    }
    if (lastDraft.current === draft || session.mode === 'private') {
      return;
    }
    lastDraft.current = draft;
    setMessage('در حال ذخیره…');
    const persist = () => {
      if (pending.current !== persist) {
        return true;
      }
      const ok = session.save(draft, max.current);
      if (ok) {
        pending.current = null;
      }
      update(ok ? 'تغییرات ذخیره شد.' : '');
      return ok;
    };
    pending.current = persist;
    const timer = setTimeout(persist, 350);
    return () => clearTimeout(timer);
  }, [draft, session, type, update]);

  function remove() {
    if (session.remove()) {
      populate('پیش‌نویس حذف شد.');
    } else {
      update();
    }
  }
  function keep() {
    if (!draft) {
      return;
    }
    // Flush the temporary edit first, so an outstanding debounce cannot
    // hide a failed request for long-term storage.
    if (mode === 'tab' && pending.current) {
      pending.current();
    }
    if (session.save(draft, limit, true)) {
      pending.current = null;
      update('روی این دستگاه ذخیره شد.');
    } else {
      update();
    }
  }
  function switchTo(id: string, confirmed = false) {
    if (pending.current && !pending.current()) {
      return;
    }
    if (!confirmed && mode !== 'device') {
      setAction({ type: 'switch', id });
      return;
    }
    if (id ? session.open(id) : session.start()) {
      populate();
    } else {
      update();
    }
  }

  if (!draft) {
    return (
      <p role="status" className="text-sm text-(--text-muted)">
        در حال بررسی پیش‌نویس این مرورگر…
      </p>
    );
  }

  return (
    <section
      aria-label="نگهداری پیش‌نویس"
      className="mb-5 space-y-2 rounded-lg border border-(--border-light) bg-(--surface-1) p-3 text-xs leading-6"
    >
      <p className="text-(--text-secondary)">
        {
          {
            device:
              'ذخیره خودکار روی این دستگاه فعال است. افراد دیگر این مرورگر می‌توانند این پیش‌نویس را ببینند.',
            tab: 'ویرایش‌ها فقط در این تب نگهداری می‌شوند. برای استفاده بعدی، روی دستگاه ذخیره کنید.',
            private: 'ذخیره خودکار خاموش است. با بازخوانی صفحه، تغییرات از دست می‌روند.',
          }[mode]
        }
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-bold">
        {mode !== 'device' && (
          <button type="button" disabled={disabled} onClick={keep} className="text-primary">
            ذخیره روی این دستگاه
          </button>
        )}
        {mode === 'tab' && (
          <button
            type="button"
            disabled={disabled}
            className="text-primary"
            onClick={() => {
              if (session.start('private')) {
                pending.current = null;
              }
              update();
            }}
          >
            خاموش کردن ذخیره موقت
          </button>
        )}
        {showList && mode === 'device' ? (
          <button
            type="button"
            disabled={disabled}
            className="text-primary"
            onClick={() => switchTo('')}
          >
            سند جدید
          </button>
        ) : null}
        <button
          type="button"
          disabled={disabled}
          className="text-danger"
          onClick={() => setAction({ type: 'delete' })}
        >
          حذف پیش‌نویس
        </button>
      </div>
      {showList && choices.some((row) => row.id !== draft?.id) ? (
        <select
          aria-label="باز کردن پیش‌نویس دستگاه"
          value=""
          disabled={disabled}
          onChange={(event) => switchTo(event.target.value)}
          className="block w-full max-w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-2 py-2 text-(--text-primary)"
        >
          <option value="" disabled>
            باز کردن پیش‌نویس دستگاه
          </option>
          {choices
            .filter((row) => row.id !== draft?.id)
            .map((row) => (
              <option key={row.id} value={row.id}>
                {describe(row)} · {new Date(row.updatedAt).toLocaleString('fa-IR')}
              </option>
            ))}
        </select>
      ) : null}
      {action ? (
        <div
          role="group"
          aria-label="تأیید تغییر پیش‌نویس"
          className="space-y-2 border-t border-(--border-light) pt-2"
        >
          <p>
            {action.type === 'delete'
              ? 'پیش‌نویس فعلی و ویرایش‌های آن پاک شود؟'
              : 'با باز کردن سند دیگر، اطلاعات موقت فعلی جایگزین می‌شود. ادامه می‌دهید؟'}
          </p>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              disabled={disabled}
              className="text-danger font-bold"
              onClick={() => {
                setAction(null);
                if (action.type === 'delete') {
                  remove();
                } else {
                  switchTo(action.id, true);
                }
              }}
            >
              {action.type === 'delete' ? 'تأیید حذف' : 'باز کردن سند'}
            </button>
            <button type="button" onClick={() => setAction(null)} className="text-primary">
              انصراف
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : (
        <p role="status" className="text-(--text-muted)">
          {message}
        </p>
      )}
    </section>
  );
}
