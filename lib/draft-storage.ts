type DraftBase = {
  id: string;
  updatedAt: string;
  documentType?: string;
};

type DraftStorageOptions<T extends DraftBase> = {
  storageKey: string;
  idPrefix: string;
  freeMaxDrafts: number;
  validate?: (row: unknown) => row is T;
  filterByType?: (draft: T, type: string) => boolean;
};

export function createDraftStorage<T extends DraftBase>(options: DraftStorageOptions<T>) {
  const { storageKey, idPrefix, freeMaxDrafts, filterByType } = options;

  // A missing key is an empty collection. A malformed or inaccessible key
  // must never be treated as permission to overwrite the user's documents.
  function readDrafts(): T[] | null {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw === null) {
        return [];
      }
      const value: unknown = JSON.parse(raw);
      if (
        !Array.isArray(value) ||
        !value.every(
          (row) =>
            row &&
            typeof row === 'object' &&
            typeof row.id === 'string' &&
            row.id.trim() &&
            typeof row.updatedAt === 'string' &&
            (!options.validate || options.validate(row)),
        )
      ) {
        return null;
      }
      const drafts = value as T[];
      return new Set(drafts.map((draft) => draft.id)).size === drafts.length ? drafts : null;
    } catch {
      return null;
    }
  }

  function loadDrafts(): T[] {
    return readDrafts() ?? [];
  }

  function persist(drafts: T[]) {
    try {
      const serialized = JSON.stringify(drafts);
      if (drafts.length === 0) {
        localStorage.removeItem(storageKey);
        return localStorage.getItem(storageKey) === null;
      }
      localStorage.setItem(storageKey, serialized);
      return localStorage.getItem(storageKey) === serialized;
    } catch {
      return false;
    }
  }

  function saveDraft(draft: T): boolean {
    const existing = readDrafts();
    if (!existing || !draft.id.trim()) {
      return false;
    }
    const updated = { ...draft, updatedAt: new Date().toISOString() };
    const idx = existing.findIndex((d) => d.id === draft.id);
    if (idx >= 0) {
      existing[idx] = updated;
    } else {
      existing.push(updated);
    }
    return persist(existing);
  }

  function loadDraft(id: string): T | undefined {
    return loadDrafts().find((d) => d.id === id);
  }

  function deleteDraft(id: string): boolean {
    const existing = readDrafts();
    if (!existing?.some((draft) => draft.id === id)) {
      return false;
    }
    return persist(existing.filter((draft) => draft.id !== id));
  }

  function getDraftCount(): number {
    return loadDrafts().length;
  }

  function canSaveDraft(type?: string): boolean {
    const drafts = readDrafts();
    if (!drafts) {
      return false;
    }
    if (!type) {
      return drafts.length < freeMaxDrafts;
    }
    const count = filterByType
      ? drafts.filter((d) => filterByType(d, type)).length
      : drafts.filter((d) => d.documentType === type).length;
    return count < freeMaxDrafts;
  }

  function createDraftId(): string {
    return `${idPrefix}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  return {
    saveDraft,
    readDrafts,
    loadDrafts,
    loadDraft,
    deleteDraft,
    getDraftCount,
    canSaveDraft,
    createDraftId,
  };
}
