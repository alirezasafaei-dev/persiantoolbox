export interface DocumentIdentity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

type Row = DocumentIdentity & { documentType: string };

export interface DocumentStore<T extends Row> {
  requireExplicitOpen?: boolean;
  readDrafts: () => T[] | null;
  saveDraft: (value: T) => boolean;
  deleteDraft: (id: string) => boolean;
  createDraftId: () => string;
  isDocument: (value: unknown) => value is T;
}

type Mode = 'tab' | 'device' | 'private';

export const storageError =
  'مرورگر اجازه ذخیره یا خواندن پیش‌نویس را نداد. قبل از خروج، از اطلاعاتتان نسخه بگیرید.';
const changedElsewhere =
  'این نسخه در تب دیگری تغییر کرده یا حذف شده است. برای جلوگیری از بازنویسی، تغییرات اخیر ذخیره نشد.';

export class DocumentDraftSession<T extends Row> {
  readonly key: string;
  mode: Mode = 'tab';
  current: T | undefined;
  error = '';
  private blocked = false;

  constructor(
    private store: DocumentStore<T>,
    readonly type: string,
  ) {
    this.key = `persian-tools.document-tab.v1.${type}`;
  }

  identity(): DocumentIdentity {
    const now = new Date().toISOString();
    return {
      id: this.current?.id ?? this.store.createDraftId(),
      createdAt: this.current?.createdAt ?? now,
      updatedAt: this.current?.updatedAt ?? now,
    };
  }

  list() {
    return this.store
      .readDrafts()
      ?.filter((d) => d.documentType === this.type)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  restore() {
    const saved = this.list();
    if (!saved) {
      this.error = 'پیش‌نویس‌های دستگاه قابل خواندن نیستند. اطلاعات قبلی جایگزین نمی‌شود.';
    }
    try {
      const raw = sessionStorage.getItem(this.key);
      if (raw === null) {
        // Some stores are module namespaces. Only inspect the opt-in flag
        // when it is actually exported by this store.
        if (Object.hasOwn(this.store, 'requireExplicitOpen') && this.store.requireExplicitOpen) {
          return;
        }
        this.current = saved?.[0];
        if (this.current) {
          this.mode = 'device';
        }
        return;
      }
      const tab = JSON.parse(raw);
      if (tab?.mode === 'private') {
        this.mode = 'private';
        return;
      }
      if (tab?.mode === 'tab') {
        if (tab.value === undefined) {
          return;
        }
        if (!this.store.isDocument(tab.value) || tab.value.documentType !== this.type) {
          throw new Error();
        }
        this.current = tab.value;
        return;
      }
      if (tab?.mode === 'device' && typeof tab.id === 'string') {
        this.current = saved?.find((d) => d.id === tab.id);
        if (this.current) {
          this.mode = 'device';
        }
        return;
      }
      throw new Error();
    } catch {
      this.blocked = true;
      this.error = storageError;
    }
  }

  private writeTab(
    state: { mode: 'tab'; value?: T } | { mode: 'device'; id: string } | { mode: 'private' },
  ) {
    try {
      if (this.blocked) {
        return false;
      }
      const raw = JSON.stringify(state);
      sessionStorage.setItem(this.key, raw);
      if (sessionStorage.getItem(this.key) === raw) {
        return true;
      }
    } catch {
      // Storage may be disabled or full.
    }
    this.error = storageError;
    return false;
  }

  private unchanged() {
    const previous = this.current;
    const saved = this.store.readDrafts()?.find((row) => row.id === previous?.id);
    if (!saved || !previous || JSON.stringify(saved) !== JSON.stringify(previous)) {
      this.error = changedElsewhere;
      return false;
    }
    return true;
  }

  save(draft: T, limit: number, permanent = false) {
    if (this.blocked || draft.documentType !== this.type || !this.store.isDocument(draft)) {
      this.error = storageError;
      return false;
    }
    this.error = '';
    if (!permanent && this.mode === 'private') {
      return true;
    }
    if (!permanent && this.mode === 'tab') {
      if (!this.writeTab({ mode: 'tab', value: draft })) {
        return false;
      }
      this.current = draft;
      return true;
    }
    if (this.mode === 'device') {
      if (this.current?.id !== draft.id || !this.unchanged()) {
        return false;
      }
    } else {
      const saved = this.store.readDrafts();
      if (!saved || saved.some((row) => row.id === draft.id)) {
        this.error = storageError;
        return false;
      }
      if (saved.filter((row) => row.documentType === this.type).length >= limit) {
        this.error = `سقف ${limit.toLocaleString(
          'fa-IR',
        )} پیش‌نویس این نوع سند روی دستگاه پر است. یکی از موارد قبلی را باز و حذف کنید.`;
        return false;
      }
    }
    if (!this.store.saveDraft(draft)) {
      this.error = storageError;
      return false;
    }
    const committed = this.store.readDrafts()?.find((row) => row.id === draft.id);
    if (!committed) {
      this.error = storageError;
      return false;
    }
    this.current = committed;
    this.mode = 'device';
    return this.writeTab({ mode: 'device', id: draft.id });
  }

  open(id: string) {
    const row = this.list()?.find((item) => item.id === id);
    if (!row) {
      this.error = changedElsewhere;
      return false;
    }
    if (!this.writeTab({ mode: 'device', id: row.id })) {
      return false;
    }
    this.current = row;
    this.mode = 'device';
    this.error = '';
    return true;
  }

  start(mode: 'tab' | 'private' = 'tab') {
    if (!this.writeTab({ mode })) {
      return false;
    }
    this.current = undefined;
    this.mode = mode;
    this.error = '';
    return true;
  }

  remove() {
    if (this.mode === 'device') {
      if (!this.current || !this.unchanged()) {
        return false;
      }
      if (!this.store.deleteDraft(this.current.id)) {
        this.error = 'حذف پیش‌نویس از دستگاه انجام نشد. دوباره تلاش کنید.';
        return false;
      }
    }
    return this.start(this.mode === 'private' ? 'private' : 'tab');
  }
}
